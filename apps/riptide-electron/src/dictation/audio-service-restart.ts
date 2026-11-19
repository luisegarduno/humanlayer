import { app, type Details, type Event } from 'electron'

let pendingRestart: Promise<boolean> | undefined

/**
 * Linux only. Chromium's audio service can keep a failed PulseAudio connection, and every later
 * getUserMedia call then reports no microphone. Ending the service makes Chromium start a fresh
 * one on the next request. Resolves true once the old service has exited.
 */
export function restartChromiumAudioService(): Promise<boolean> {
	if (process.platform !== 'linux') return Promise.resolve(false)
	if (pendingRestart) return pendingRestart
	const audio = app
		.getAppMetrics()
		.find((metric) => metric.type === 'Utility' && metric.serviceName === 'audio.mojom.AudioService')
	if (!audio) return Promise.resolve(false)
	pendingRestart = new Promise<boolean>((resolve) => {
		const cleanup = () => {
			clearTimeout(timer)
			app.removeListener('child-process-gone', onGone)
		}
		const onGone = (_event: Event, details: Details) => {
			if (details.type === 'Utility' && details.serviceName === audio.serviceName) {
				cleanup()
				resolve(true)
			}
		}
		const timer = setTimeout(() => {
			cleanup()
			resolve(false)
		}, 5_000)
		app.on('child-process-gone', onGone)
		try {
			process.kill(audio.pid, 'SIGTERM')
		} catch {
			cleanup()
			resolve(false)
		}
	}).finally(() => {
		pendingRestart = undefined
	})
	return pendingRestart
}
