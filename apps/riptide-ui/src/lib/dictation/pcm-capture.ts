import { DICTATION_MAX_SECONDS, DICTATION_SAMPLE_RATE } from '@humanlayer/riptide-electron-rpc'

import workletUrl from './pcm-worklet.ts?worker&url'
import { floatsToPcm16 } from './pcm16'

export interface PcmCapture {
	/** Stops the microphone and returns what was said, as 16-bit little-endian PCM. */
	readonly stop: () => Promise<Uint8Array>
	/** Stops the microphone and drops the recording. */
	readonly cancel: () => void
}

function isMissingMicrophone(error: unknown): boolean {
	return error instanceof DOMException && (error.name === 'NotFoundError' || error.name === 'NotReadableError')
}

/**
 * Opens the microphone. On Linux, Chromium's audio service can keep a failed PulseAudio
 * connection and report no microphone; `restartAudio` restarts it, and the request runs once more.
 */
export async function openMicrophone(
	restartAudio: () => Promise<boolean>,
	deviceId: string | null,
): Promise<MediaStream> {
	const audio: MediaTrackConstraints = {
		channelCount: 1,
		echoCancellation: true,
		noiseSuppression: true,
		autoGainControl: true,
	}
	// `ideal` falls back to the system default when the chosen microphone is unplugged.
	if (deviceId) audio.deviceId = { ideal: deviceId }
	const constraints: MediaStreamConstraints = { audio }
	try {
		return await navigator.mediaDevices.getUserMedia(constraints)
	} catch (error) {
		if (!isMissingMicrophone(error) || !(await restartAudio().catch(() => false))) throw error
		return navigator.mediaDevices.getUserMedia(constraints)
	}
}

/**
 * Records from `stream` at 16 kHz mono until stopped, or until the length limit calls `onLimit`.
 * `onChunk` receives each half second of samples as it is recorded.
 */
export async function startPcmCapture(
	stream: MediaStream,
	callbacks: {
		readonly onLevel: (level: number) => void
		readonly onLimit: () => void
		readonly onChunk?: (samples: Float32Array) => void
	},
): Promise<PcmCapture> {
	const context = new AudioContext({ sampleRate: DICTATION_SAMPLE_RATE })
	const chunks: Float32Array[] = []
	let samples = 0
	let flushed: (() => void) | undefined
	let closed = false
	const close = () => {
		if (closed) return
		closed = true
		clearTimeout(limitTimer)
		for (const track of stream.getTracks()) track.stop()
		node?.disconnect()
		void context.close()
		callbacks.onLevel(0)
	}
	const limitTimer = setTimeout(callbacks.onLimit, DICTATION_MAX_SECONDS * 1_000)
	let node: AudioWorkletNode | undefined
	try {
		await context.audioWorklet.addModule(workletUrl)
		node = new AudioWorkletNode(context, 'dictation-capture', { channelCount: 1 })
		node.port.onmessage = ({ data }: MessageEvent<Float32Array | number | 'flushed'>) => {
			if (data === 'flushed') flushed?.()
			else if (typeof data === 'number') callbacks.onLevel(data)
			else if (samples < DICTATION_MAX_SECONDS * DICTATION_SAMPLE_RATE) {
				chunks.push(data)
				samples += data.length
				callbacks.onChunk?.(data)
			}
		}
		context.createMediaStreamSource(stream).connect(node)
		// The processor outputs silence; connecting it keeps the graph running without playback.
		node.connect(context.destination)
		await context.resume()
	} catch (error) {
		close()
		throw error
	}
	const port = node.port
	return {
		stop: async () => {
			if (!closed) {
				await new Promise<void>((resolve) => {
					const timeout = setTimeout(resolve, 1_000)
					flushed = () => {
						clearTimeout(timeout)
						resolve()
					}
					port.postMessage('flush')
				})
			}
			close()
			return floatsToPcm16(chunks)
		},
		cancel: () => {
			close()
			chunks.length = 0
		},
	}
}
