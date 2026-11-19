/**
 * AudioWorklet that turns microphone input into mono float PCM at the context's rate (16 kHz).
 * It posts samples in half-second chunks and a smoothed input level about 20 times a second.
 */
declare const sampleRate: number
declare class AudioWorkletProcessor {
	readonly port: MessagePort
}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void

class DictationCaptureProcessor extends AudioWorkletProcessor {
	private chunk = new Float32Array(Math.round(sampleRate / 2))
	private length = 0
	private levelEnergy = 0
	private levelSamples = 0
	private level = 0

	constructor() {
		super()
		this.port.onmessage = ({ data }) => {
			if (data !== 'flush') return
			this.publish()
			this.port.postMessage('flushed')
		}
	}

	private publish() {
		if (!this.length) return
		const pcm = this.chunk.slice(0, this.length)
		this.port.postMessage(pcm, [pcm.buffer])
		this.length = 0
	}

	process(inputs: Float32Array[][]): boolean {
		const channels = inputs[0]
		const first = channels?.[0]
		if (!channels || !first) return true
		for (let i = 0; i < first.length; i++) {
			let sample = 0
			for (const channel of channels) sample += channel[i] ?? 0
			sample /= channels.length
			this.chunk[this.length++] = sample
			if (this.length === this.chunk.length) this.publish()
			this.levelEnergy += sample * sample
			this.levelSamples++
		}
		if (this.levelSamples >= sampleRate / 20) {
			const target = Math.min(1, Math.sqrt(this.levelEnergy / this.levelSamples) * 4)
			// Rise quickly and fall slowly, so the meter reads as speech rather than flicker.
			this.level = target > this.level ? target : this.level * 0.8 + target * 0.2
			this.port.postMessage(this.level)
			this.levelEnergy = 0
			this.levelSamples = 0
		}
		return true
	}
}

registerProcessor('dictation-capture', DictationCaptureProcessor)
