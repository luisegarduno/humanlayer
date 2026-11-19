import type { DictationDownloadEvent, DictationStatus } from '@humanlayer/riptide-electron-rpc'
import * as Effect from 'effect/Effect'
import * as Stream from 'effect/Stream'

import { electronClientRuntime } from '@/effects/electron-rpc/electron-client-runtime'
import { ElectronRpcClient } from '@/effects/electron-rpc/electron-rpc-client.service'

export function getDictationStatus(): Promise<DictationStatus> {
	return electronClientRuntime.runPromise(ElectronRpcClient.use((client) => client.GetDictationStatus()))
}

/** Resolves once the model is downloaded and verified. Aborting the signal cancels the download. */
export function downloadDictationModel(
	modelId: string,
	onEvent: (event: DictationDownloadEvent) => void,
	signal: AbortSignal,
): Promise<void> {
	return electronClientRuntime.runPromise(
		Effect.gen(function* () {
			const client = yield* ElectronRpcClient
			yield* client
				.DownloadDictationModel({ modelId })
				.pipe(Stream.runForEach((event) => Effect.sync(() => onEvent(event))))
		}),
		{ signal },
	)
}

export function deleteDictationModel(modelId: string): Promise<void> {
	return electronClientRuntime.runPromise(ElectronRpcClient.use((client) => client.DeleteDictationModel({ modelId })))
}

export async function transcribeDictation(input: {
	modelId: string
	pcm: Uint8Array
	language: string | undefined
}): Promise<string> {
	const result = await electronClientRuntime.runPromise(
		ElectronRpcClient.use((client) => client.TranscribeDictation(input)),
	)
	return result.text
}

export function restartAudioService(): Promise<boolean> {
	return electronClientRuntime.runPromise(ElectronRpcClient.use((client) => client.RestartAudioService()))
}
