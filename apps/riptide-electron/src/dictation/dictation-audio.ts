/** Converts signed 16-bit little-endian PCM to the float samples transcribe.cpp takes. */
export function pcm16ToFloat32(bytes: Uint8Array): Float32Array {
	const samples = Math.floor(bytes.byteLength / 2)
	const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2)
	const out = new Float32Array(samples)
	for (let i = 0; i < samples; i++) out[i] = view.getInt16(i * 2, true) / 32_768
	return out
}

const WINDOW = 1_600 // 100 ms at 16 kHz

/**
 * Splits audio into pieces no longer than `maxSamples`, cutting each piece at the quietest
 * 100 ms window in its last fifth, so a cut rarely lands inside a word.
 */
export function splitAtQuietPoints(pcm: Float32Array, maxSamples: number): Float32Array[] {
	if (maxSamples <= 0 || pcm.length <= maxSamples) return [pcm]
	const pieces: Float32Array[] = []
	let start = 0
	while (pcm.length - start > maxSamples) {
		const searchFrom = start + Math.floor(maxSamples * 0.8)
		const searchTo = start + maxSamples - WINDOW
		let cut = start + maxSamples
		let quietest = Number.POSITIVE_INFINITY
		for (let at = searchFrom; at <= searchTo; at += WINDOW / 2) {
			let energy = 0
			for (let i = at; i < at + WINDOW; i++) energy += (pcm[i] ?? 0) ** 2
			if (energy < quietest) {
				quietest = energy
				cut = at + WINDOW / 2
			}
		}
		pieces.push(pcm.subarray(start, cut))
		start = cut
	}
	pieces.push(pcm.subarray(start))
	return pieces
}

/** Joins transcribed pieces with single spaces. */
export function joinTranscripts(texts: ReadonlyArray<string>): string {
	return texts
		.map((text) => text.trim())
		.filter(Boolean)
		.join(' ')
}
