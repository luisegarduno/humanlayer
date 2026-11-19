import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { type DictationCatalogEntry, dictationModelUrl } from './dictation-catalog'

export type DictationFetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>

export function dictationModelPath(modelsDirectory: string, entry: DictationCatalogEntry): string {
	return join(modelsDirectory, entry.filename)
}

/** A model counts as installed once a file of the expected size is in place; downloads verify the hash first. */
export async function isDictationModelInstalled(modelsDirectory: string, entry: DictationCatalogEntry) {
	try {
		return (await stat(dictationModelPath(modelsDirectory, entry))).size === entry.sizeBytes
	} catch {
		return false
	}
}

/**
 * Downloads a model to a `.part` file, checks its size and SHA-256, then moves it into place,
 * so an interrupted or corrupted download never looks installed.
 */
export async function downloadDictationModel(input: {
	readonly entry: DictationCatalogEntry
	readonly modelsDirectory: string
	readonly fetch: DictationFetch
	readonly signal: AbortSignal
	readonly onProgress: (receivedBytes: number) => void
}): Promise<void> {
	const { entry, modelsDirectory, signal } = input
	await mkdir(modelsDirectory, { recursive: true })
	const finalPath = dictationModelPath(modelsDirectory, entry)
	const partPath = `${finalPath}.part`
	try {
		const response = await input.fetch(dictationModelUrl(entry), { signal })
		if (!response.ok || !response.body) throw new Error(`Hugging Face answered ${response.status}`)
		const hash = createHash('sha256')
		let received = 0
		let reportedAt = 0
		const meter = new Transform({
			transform(chunk: Buffer, _encoding, callback) {
				hash.update(chunk)
				received += chunk.length
				const now = Date.now()
				if (now - reportedAt >= 200) {
					reportedAt = now
					input.onProgress(received)
				}
				callback(null, chunk)
			},
		})
		await pipeline(
			Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
			meter,
			createWriteStream(partPath, { mode: 0o600 }),
			{ signal },
		)
		input.onProgress(received)
		if (received !== entry.sizeBytes) throw new Error(`Expected ${entry.sizeBytes} bytes, received ${received}`)
		if (hash.digest('hex') !== entry.sha256) throw new Error('The downloaded file did not match its checksum')
		await rename(partPath, finalPath)
	} finally {
		await rm(partPath, { force: true })
	}
}
