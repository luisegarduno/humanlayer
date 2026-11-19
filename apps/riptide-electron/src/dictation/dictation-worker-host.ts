import type { UtilityProcess } from 'electron'

import {
	type DictationWorkerReply,
	type DictationWorkerRequest,
	isDictationWorkerReply,
} from './dictation-worker-protocol'

type RequestBody =
	| { readonly kind: 'load'; readonly path: string }
	| { readonly kind: 'transcribe'; readonly pcm: Uint8Array; readonly language?: string }

export interface DictationWorkerHostOptions {
	/** Starts the utility process; `cpuOnly` keeps GPU drivers out of it. */
	readonly spawn: (cpuOnly: boolean) => UtilityProcess
	/** The model stays loaded this long after the last clip, then the process exits to free memory. */
	readonly idleMs: number
}

export interface DictationWorkerHost {
	readonly transcribe: (modelPath: string, pcm: Uint8Array, language: string | undefined) => Promise<string>
	/** Ends the process if it has `modelPath` loaded, so the file can be deleted. */
	readonly release: (modelPath: string) => void
	readonly dispose: () => void
}

/**
 * Runs transcription in one utility process, one clip at a time. When the process dies while
 * loading a model, the next one starts CPU only, since GPU driver setup is the usual cause.
 */
export function makeDictationWorkerHost(options: DictationWorkerHostOptions): DictationWorkerHost {
	let child: UtilityProcess | undefined
	let loadedPath: string | undefined
	let cpuOnly = false
	let nextId = 1
	let idleTimer: ReturnType<typeof setTimeout> | undefined
	let queue: Promise<unknown> = Promise.resolve()
	const pending = new Map<number, (reply: DictationWorkerReply | Error) => void>()

	const stop = () => {
		if (idleTimer) clearTimeout(idleTimer)
		idleTimer = undefined
		child?.kill()
		child = undefined
		loadedPath = undefined
	}

	const start = (): UtilityProcess => {
		const process = options.spawn(cpuOnly)
		process.on('message', (message: unknown) => {
			if (!isDictationWorkerReply(message)) return
			const settle = pending.get(message.id)
			pending.delete(message.id)
			settle?.(message)
		})
		process.once('exit', (code) => {
			if (child === process) {
				child = undefined
				loadedPath = undefined
			}
			for (const settle of pending.values()) settle(new WorkerExitedError(code))
			pending.clear()
		})
		child = process
		return process
	}

	const send = (process: UtilityProcess, body: RequestBody) =>
		new Promise<DictationWorkerReply & { ok: true }>((resolve, reject) => {
			const id = nextId++
			pending.set(id, (reply) => {
				if (reply instanceof Error) reject(reply)
				else if (reply.ok) resolve(reply)
				else reject(new Error(reply.message))
			})
			process.postMessage({ id, ...body } satisfies DictationWorkerRequest)
		})

	const ensureLoaded = async (modelPath: string): Promise<UtilityProcess> => {
		if (child && loadedPath === modelPath) return child
		try {
			const process = child ?? start()
			await send(process, { kind: 'load', path: modelPath })
			loadedPath = modelPath
			return process
		} catch (error) {
			if (!(error instanceof WorkerExitedError) || cpuOnly) throw error
			cpuOnly = true
			const process = start()
			await send(process, { kind: 'load', path: modelPath })
			loadedPath = modelPath
			return process
		}
	}

	const serialized = <A>(task: () => Promise<A>): Promise<A> => {
		const run = queue.then(task, task)
		queue = run.catch(() => undefined)
		return run
	}

	return {
		transcribe: (modelPath, pcm, language) =>
			serialized(async () => {
				if (idleTimer) clearTimeout(idleTimer)
				try {
					const process = await ensureLoaded(modelPath)
					const reply = await send(process, { kind: 'transcribe', pcm, language })
					return reply.text ?? ''
				} finally {
					idleTimer = setTimeout(stop, options.idleMs)
				}
			}),
		release: (modelPath) => {
			if (loadedPath === modelPath) stop()
		},
		dispose: stop,
	}
}

export class WorkerExitedError extends Error {
	constructor(code: number) {
		super(`The speech process stopped (exit code ${code})`)
		this.name = 'WorkerExitedError'
	}
}
