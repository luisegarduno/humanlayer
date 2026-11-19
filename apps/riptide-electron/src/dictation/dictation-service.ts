import type { DictationDownloadEvent, DictationStatus } from '@humanlayer/riptide-electron-rpc'
import * as Context from 'effect/Context'
import * as Data from 'effect/Data'
import type * as Effect from 'effect/Effect'
import type * as Stream from 'effect/Stream'

export class DictationFailure extends Data.TaggedError('DictationFailure')<{
	/** Safe to show: says what failed in the user's terms. */
	readonly message: string
	readonly cause?: unknown
}> {}

export interface DictationServiceShape {
	readonly status: Effect.Effect<DictationStatus>
	readonly download: (modelId: string) => Stream.Stream<DictationDownloadEvent, DictationFailure>
	readonly remove: (modelId: string) => Effect.Effect<void, DictationFailure>
	readonly transcribe: (input: {
		readonly modelId: string
		readonly pcm: Uint8Array
		readonly language?: string | undefined
	}) => Effect.Effect<{ readonly text: string }, DictationFailure>
	readonly restartAudioService: Effect.Effect<boolean>
}

export class DictationService extends Context.Service<DictationService, DictationServiceShape>()('DictationService') {}
