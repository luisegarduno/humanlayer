import { rm } from 'node:fs/promises'
import { join } from 'node:path'

import {
	DictationDownloadCompleted,
	type DictationDownloadEvent,
	DictationDownloadProgress,
} from '@humanlayer/riptide-electron-rpc'
import * as Cause from 'effect/Cause'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Queue from 'effect/Queue'
import * as Stream from 'effect/Stream'
import { net, utilityProcess } from 'electron'

import type { ElectronConfig } from '../config/electron-config'
import { restartChromiumAudioService } from './audio-service-restart'
import { DICTATION_CATALOG, findDictationModel, isDictationPlatformSupported } from './dictation-catalog'
import { dictationModelPath, downloadDictationModel, isDictationModelInstalled } from './dictation-download'
import { DictationFailure, DictationService } from './dictation-service'
import { makeDictationWorkerHost } from './dictation-worker-host'

const IDLE_MS = 10 * 60_000

export const makeDictationServiceLive = (config: Pick<ElectronConfig, 'userDataPath'>) =>
	Layer.effect(
		DictationService,
		Effect.gen(function* () {
			const modelsDirectory = join(config.userDataPath, 'speech-models')
			const supported = isDictationPlatformSupported(process.platform, process.arch)
			const downloading = new Set<string>()
			const host = makeDictationWorkerHost({
				idleMs: IDLE_MS,
				spawn: (cpuOnly) => {
					const env: NodeJS.ProcessEnv = { ...process.env }
					// Backend registration can start GPU drivers even when the model runs on the CPU.
					if (cpuOnly) env.TRANSCRIBE_BACKENDS = 'cpu'
					return utilityProcess.fork(join(__dirname, 'dictation-worker.mjs'), [], {
						serviceName: 'HumanLayer dictation',
						env,
					})
				},
			})
			yield* Effect.addFinalizer(() => Effect.sync(host.dispose))

			const entryFor = (modelId: string) => {
				const entry = findDictationModel(modelId)
				return entry
					? Effect.succeed(entry)
					: Effect.fail(new DictationFailure({ message: `Unknown speech model ${modelId}` }))
			}

			const status = Effect.promise(async () => ({
				supported,
				models: await Promise.all(
					DICTATION_CATALOG.map(async (entry) => ({
						id: entry.id,
						name: entry.name,
						description: entry.description,
						sizeBytes: entry.sizeBytes,
						languages: [...entry.languages],
						installed: await isDictationModelInstalled(modelsDirectory, entry),
					})),
				),
			})).pipe(Effect.withSpan('dictation.status'))

			const download = (modelId: string) =>
				Stream.unwrap(
					Effect.gen(function* () {
						const entry = yield* entryFor(modelId)
						if (!supported)
							return yield* new DictationFailure({
								message: 'Dictation is not available on this platform',
							})
						return Stream.callback<DictationDownloadEvent, DictationFailure>((queue) =>
							Effect.acquireRelease(
								Effect.sync(() => {
									const controller = new AbortController()
									if (downloading.has(entry.id)) {
										Queue.failCauseUnsafe(
											queue,
											Cause.fail(
												new DictationFailure({ message: 'This model is already downloading' }),
											),
										)
										return controller
									}
									downloading.add(entry.id)
									downloadDictationModel({
										entry,
										modelsDirectory,
										signal: controller.signal,
										fetch: (url, init) => net.fetch(url, init),
										onProgress: (receivedBytes) =>
											Queue.offerUnsafe(
												queue,
												DictationDownloadProgress.make({
													receivedBytes,
													totalBytes: entry.sizeBytes,
												}),
											),
									}).then(
										() => {
											Queue.offerUnsafe(queue, DictationDownloadCompleted.make({}))
											Queue.endUnsafe(queue)
										},
										(cause: unknown) =>
											Queue.failCauseUnsafe(
												queue,
												Cause.fail(
													new DictationFailure({
														message: `Could not download ${entry.name}. ${cause instanceof Error ? cause.message : String(cause)}`,
														cause,
													}),
												),
											),
									)
									return controller
								}),
								(controller) =>
									Effect.sync(() => {
										controller.abort()
										downloading.delete(entry.id)
									}),
							),
						)
					}),
				).pipe(Stream.withSpan('dictation.download'))

			const remove = Effect.fn('dictation.remove')(function* (modelId: string) {
				const entry = yield* entryFor(modelId)
				const path = dictationModelPath(modelsDirectory, entry)
				host.release(path)
				yield* Effect.tryPromise({
					try: () => rm(path, { force: true }),
					catch: (cause) => new DictationFailure({ message: `Could not delete ${entry.name}`, cause }),
				})
			})

			const transcribe = Effect.fn('dictation.transcribe')(function* (input: {
				readonly modelId: string
				readonly pcm: Uint8Array
				readonly language?: string | undefined
			}) {
				const entry = yield* entryFor(input.modelId)
				if (!(yield* Effect.promise(() => isDictationModelInstalled(modelsDirectory, entry))))
					return yield* new DictationFailure({ message: `${entry.name} is not downloaded` })
				const text = yield* Effect.tryPromise({
					try: () => host.transcribe(dictationModelPath(modelsDirectory, entry), input.pcm, input.language),
					catch: (cause) =>
						new DictationFailure({
							message: `Could not transcribe the recording. ${cause instanceof Error ? cause.message : String(cause)}`,
							cause,
						}),
				})
				return { text }
			})

			const restartAudioService = Effect.promise(restartChromiumAudioService).pipe(
				Effect.withSpan('dictation.restart_audio_service'),
			)

			return DictationService.of({ status, download, remove, transcribe, restartAudioService })
		}),
	)
