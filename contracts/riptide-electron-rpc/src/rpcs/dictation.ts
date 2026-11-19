import * as Rpc from 'effect/rpc/Rpc'
import * as Schema from 'effect/Schema'

/** Speech is captured at this rate, mono, as signed 16-bit little-endian PCM. */
export const DICTATION_SAMPLE_RATE = 16_000
/** The longest recording the host transcribes in one go. */
export const DICTATION_MAX_SECONDS = 300

export const DictationModel = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	description: Schema.String,
	sizeBytes: Schema.Number,
	languages: Schema.Array(Schema.String),
	installed: Schema.Boolean,
})
export type DictationModel = typeof DictationModel.Type

export const DictationStatus = Schema.Struct({
	/** False where no prebuilt speech engine exists for this platform. */
	supported: Schema.Boolean,
	models: Schema.Array(DictationModel),
})
export type DictationStatus = typeof DictationStatus.Type

export const DictationDownloadProgress = Schema.TaggedStruct('DictationDownloadProgress', {
	receivedBytes: Schema.Number,
	totalBytes: Schema.Number,
})

export const DictationDownloadCompleted = Schema.TaggedStruct('DictationDownloadCompleted', {})

export const DictationDownloadEvent = Schema.Union([DictationDownloadProgress, DictationDownloadCompleted])
export type DictationDownloadEvent = typeof DictationDownloadEvent.Type

export class DictationError extends Schema.TaggedError<DictationError>()('DictationError', {
	message: Schema.String,
}) {}

export class GetDictationStatus extends Rpc.make('GetDictationStatus', {
	success: DictationStatus,
}) {}

/** Streams progress, then one completed event once the file is verified and in place. */
export class DownloadDictationModel extends Rpc.make('DownloadDictationModel', {
	payload: { modelId: Schema.String },
	success: DictationDownloadEvent,
	error: DictationError,
	stream: true,
}) {}

export class DeleteDictationModel extends Rpc.make('DeleteDictationModel', {
	payload: { modelId: Schema.String },
	success: Schema.Void,
	error: DictationError,
}) {}

export class TranscribeDictation extends Rpc.make('TranscribeDictation', {
	payload: {
		modelId: Schema.String,
		/** Mono PCM at DICTATION_SAMPLE_RATE, signed 16-bit little-endian. */
		pcm: Schema.Uint8Array,
		/** A BCP 47 tag such as `en-US`; used when the model takes a source language. */
		language: Schema.optional(Schema.String),
	},
	success: Schema.Struct({ text: Schema.String }),
	error: DictationError,
}) {}

/**
 * Linux only: restarts Chromium's audio service, which can keep a failed PulseAudio connection
 * and then report no microphone. Resolves true when the service restarted.
 */
export class RestartAudioService extends Rpc.make('RestartAudioService', {
	success: Schema.Boolean,
}) {}
