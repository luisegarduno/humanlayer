import { DictationError } from '@humanlayer/riptide-electron-rpc'
import * as Effect from 'effect/Effect'
import * as Stream from 'effect/Stream'

import { type DictationFailure, DictationService } from '../../dictation/dictation-service'

const toRpcError = (failure: DictationFailure) => new DictationError({ message: failure.message })

export const getDictationStatusHandler = Effect.fn('rpc.get_dictation_status')(function* () {
	return yield* (yield* DictationService).status
})

// Returns the stream itself: when the renderer stops listening, the download is cancelled.
export const downloadDictationModelHandler = (input: { readonly modelId: string }) =>
	Stream.unwrap(
		Effect.gen(function* () {
			const service = yield* DictationService
			return service.download(input.modelId)
		}),
	).pipe(
		Stream.tapError((failure) => Effect.logWarning('Dictation model download failed', failure)),
		Stream.mapError(toRpcError),
	)

export const deleteDictationModelHandler = Effect.fn('rpc.delete_dictation_model')(function* (input: {
	readonly modelId: string
}) {
	return yield* (yield* DictationService).remove(input.modelId).pipe(Effect.mapError(toRpcError))
})

export const transcribeDictationHandler = Effect.fn('rpc.transcribe_dictation')(function* (input: {
	readonly modelId: string
	readonly pcm: Uint8Array
	readonly language?: string | undefined
}) {
	return yield* (yield* DictationService).transcribe(input).pipe(
		Effect.tapError((failure) => Effect.logWarning('Dictation failed', failure)),
		Effect.mapError(toRpcError),
	)
})

export const restartAudioServiceHandler = Effect.fn('rpc.restart_audio_service')(function* () {
	return yield* (yield* DictationService).restartAudioService
})
