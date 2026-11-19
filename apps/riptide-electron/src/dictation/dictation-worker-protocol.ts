/** Messages between the main process and the dictation utility process. */
export type DictationWorkerRequest =
	| { readonly id: number; readonly kind: 'load'; readonly path: string }
	| {
			readonly id: number
			readonly kind: 'transcribe'
			/** Mono 16 kHz PCM, signed 16-bit little-endian. */
			readonly pcm: Uint8Array
			readonly language?: string
	  }

export type DictationWorkerReply =
	| { readonly id: number; readonly ok: true; readonly text?: string; readonly backend?: string }
	| { readonly id: number; readonly ok: false; readonly message: string }

export function isDictationWorkerReply(value: unknown): value is DictationWorkerReply {
	return (
		typeof value === 'object' &&
		value !== null &&
		'id' in value &&
		typeof value.id === 'number' &&
		'ok' in value &&
		typeof value.ok === 'boolean'
	)
}
