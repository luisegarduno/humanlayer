/** Converts float samples to the signed 16-bit little-endian bytes the host takes. */
export function floatsToPcm16(chunks: ReadonlyArray<Float32Array>): Uint8Array {
	const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
	const bytes = new Uint8Array(total * 2)
	const view = new DataView(bytes.buffer)
	let offset = 0
	for (const chunk of chunks)
		for (const sample of chunk) {
			const clamped = Math.max(-1, Math.min(1, sample))
			view.setInt16(offset, clamped < 0 ? clamped * 32_768 : clamped * 32_767, true)
			offset += 2
		}
	return bytes
}
