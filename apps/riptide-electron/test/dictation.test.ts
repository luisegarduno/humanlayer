import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { UtilityProcess } from 'electron'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { joinTranscripts, pcm16ToFloat32, splitAtQuietPoints } from '../src/dictation/dictation-audio'
import {
	DICTATION_CATALOG,
	type DictationCatalogEntry,
	isDictationPlatformSupported,
} from '../src/dictation/dictation-catalog'
import { downloadDictationModel, isDictationModelInstalled } from '../src/dictation/dictation-download'
import { makeDictationWorkerHost } from '../src/dictation/dictation-worker-host'
import type { DictationWorkerRequest } from '../src/dictation/dictation-worker-protocol'

describe('dictation audio', () => {
	test('converts 16-bit PCM to floats', () => {
		const bytes = new Uint8Array(6)
		const view = new DataView(bytes.buffer)
		view.setInt16(0, 0, true)
		view.setInt16(2, 16_384, true)
		view.setInt16(4, -32_768, true)
		expect(Array.from(pcm16ToFloat32(bytes))).toEqual([0, 0.5, -1])
	})

	test('leaves short audio whole', () => {
		const pcm = new Float32Array(1_000)
		expect(splitAtQuietPoints(pcm, 2_000)).toEqual([pcm])
		expect(splitAtQuietPoints(pcm, 0)).toEqual([pcm])
	})

	test('cuts long audio at the quiet window near each limit', () => {
		const pcm = new Float32Array(48_000).fill(0.5)
		pcm.fill(0, 14_000, 15_600)
		const pieces = splitAtQuietPoints(pcm, 16_000)
		expect(pieces.reduce((total, piece) => total + piece.length, 0)).toBe(48_000)
		expect(pieces.every((piece) => piece.length <= 16_000)).toBe(true)
		const firstCut = pieces[0]?.length ?? 0
		expect(firstCut).toBeGreaterThanOrEqual(14_000)
		expect(firstCut).toBeLessThanOrEqual(15_600)
	})

	test('joins transcripts without empty pieces', () => {
		expect(joinTranscripts([' Hello there. ', '', 'How are you?'])).toBe('Hello there. How are you?')
	})
})

describe('dictation catalog', () => {
	test('offers Parakeet and Canary with pinned revisions', () => {
		expect(DICTATION_CATALOG.map((entry) => entry.id)).toEqual(['parakeet-unified-en-0.6b', 'canary-180m-flash'])
		for (const entry of DICTATION_CATALOG) {
			expect(entry.revision).toMatch(/^[0-9a-f]{40}$/)
			expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/)
		}
	})

	test.each([
		['linux', 'x64', true],
		['linux', 'arm64', true],
		['darwin', 'arm64', true],
		['win32', 'x64', true],
		['win32', 'arm64', false],
		['linux', 'ia32', false],
	])('supports %s %s: %s', (platform, arch, expected) => {
		expect(isDictationPlatformSupported(platform, arch)).toBe(expected)
	})
})

describe('dictation model download', () => {
	let directory: string
	const body = new TextEncoder().encode('fake model weights')
	const entry: DictationCatalogEntry = {
		...DICTATION_CATALOG[1]!,
		sizeBytes: body.length,
		sha256: createHash('sha256').update(body).digest('hex'),
	}
	const fetchBody = async () => new Response(body)

	beforeEach(async () => {
		directory = await mkdtemp(join(tmpdir(), 'dictation-'))
	})
	afterEach(async () => {
		await rm(directory, { recursive: true, force: true })
	})

	test('installs a verified file and reports progress', async () => {
		const progress: number[] = []
		await downloadDictationModel({
			entry,
			modelsDirectory: directory,
			fetch: fetchBody,
			signal: new AbortController().signal,
			onProgress: (received) => progress.push(received),
		})
		expect(await readFile(join(directory, entry.filename), 'utf8')).toBe('fake model weights')
		expect(progress.at(-1)).toBe(body.length)
		expect(await isDictationModelInstalled(directory, entry)).toBe(true)
	})

	test('keeps nothing when the checksum does not match', async () => {
		await expect(
			downloadDictationModel({
				entry: { ...entry, sha256: '0'.repeat(64) },
				modelsDirectory: directory,
				fetch: fetchBody,
				signal: new AbortController().signal,
				onProgress: () => {},
			}),
		).rejects.toThrow('checksum')
		expect(await readdir(directory)).toEqual([])
		expect(await isDictationModelInstalled(directory, entry)).toBe(false)
	})

	test('reports an HTTP failure', async () => {
		await expect(
			downloadDictationModel({
				entry,
				modelsDirectory: directory,
				fetch: async () => new Response('missing', { status: 404 }),
				signal: new AbortController().signal,
				onProgress: () => {},
			}),
		).rejects.toThrow('404')
	})
})

class FakeWorker extends EventEmitter {
	readonly requests: DictationWorkerRequest[] = []
	killed = false
	constructor(private readonly respond: (request: DictationWorkerRequest, worker: FakeWorker) => void) {
		super()
	}
	postMessage(request: DictationWorkerRequest) {
		this.requests.push(request)
		queueMicrotask(() => this.respond(request, this))
	}
	kill() {
		this.killed = true
		this.emit('exit', 0)
		return true
	}
}

describe('dictation worker host', () => {
	test('loads the model once and reuses it', async () => {
		const workers: FakeWorker[] = []
		const host = makeDictationWorkerHost({
			idleMs: 60_000,
			spawn: () => {
				const worker = new FakeWorker((request, self) =>
					self.emit('message', {
						id: request.id,
						ok: true,
						text: request.kind === 'transcribe' ? 'hello' : undefined,
					}),
				)
				workers.push(worker)
				return worker as unknown as UtilityProcess
			},
		})
		expect(await host.transcribe('/models/a.gguf', new Uint8Array(4), 'en-US')).toBe('hello')
		expect(await host.transcribe('/models/a.gguf', new Uint8Array(4), undefined)).toBe('hello')
		expect(workers).toHaveLength(1)
		expect(workers[0]?.requests.map((request) => request.kind)).toEqual(['load', 'transcribe', 'transcribe'])
		host.dispose()
		expect(workers[0]?.killed).toBe(true)
	})

	test('retries CPU only when the process dies while loading', async () => {
		const spawned: boolean[] = []
		const host = makeDictationWorkerHost({
			idleMs: 60_000,
			spawn: (cpuOnly) => {
				spawned.push(cpuOnly)
				return new FakeWorker((request, self) => {
					if (!cpuOnly) self.emit('exit', 139)
					else self.emit('message', { id: request.id, ok: true, text: 'from cpu' })
				}) as unknown as UtilityProcess
			},
		})
		expect(await host.transcribe('/models/a.gguf', new Uint8Array(4), undefined)).toBe('from cpu')
		expect(spawned).toEqual([false, true])
		host.dispose()
	})

	test('passes on a transcription error', async () => {
		const host = makeDictationWorkerHost({
			idleMs: 60_000,
			spawn: () =>
				new FakeWorker((request, self) =>
					self.emit(
						'message',
						request.kind === 'load'
							? { id: request.id, ok: true }
							: { id: request.id, ok: false, message: 'bad audio' },
					),
				) as unknown as UtilityProcess,
		})
		await expect(host.transcribe('/models/a.gguf', new Uint8Array(4), undefined)).rejects.toThrow('bad audio')
		host.dispose()
	})
})
