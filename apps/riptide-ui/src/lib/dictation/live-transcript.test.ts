import { DICTATION_SAMPLE_RATE } from '@humanlayer/riptide-electron-rpc'
import { describe, expect, test } from 'vitest'

import { createLiveTranscript, joinText, quietCut } from './live-transcript'

const seconds = (value: number, level = 0.5) => new Float32Array(Math.round(value * DICTATION_SAMPLE_RATE)).fill(level)

/** Resolves each transcription by hand, naming it after the seconds of audio it got. */
function fakeHost() {
	const calls: { seconds: number; resolve: (text: string) => void }[] = []
	return {
		calls,
		transcribe: (samples: Float32Array) =>
			new Promise<string>((resolve) => calls.push({ seconds: samples.length / DICTATION_SAMPLE_RATE, resolve })),
	}
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('quietCut', () => {
	test('cuts in the quiet stretch near the end', () => {
		const pcm = seconds(10)
		pcm.fill(0, Math.round(8 * DICTATION_SAMPLE_RATE), Math.round(8.5 * DICTATION_SAMPLE_RATE))
		const cut = quietCut(pcm) / DICTATION_SAMPLE_RATE
		expect(cut).toBeGreaterThanOrEqual(8)
		expect(cut).toBeLessThanOrEqual(8.5)
	})
})

describe('joinText', () => {
	test('joins non-empty parts with single spaces', () => {
		expect(joinText(' hello ', '', 'world')).toBe('hello world')
	})
})

describe('createLiveTranscript', () => {
	test('drafts the growing recording one transcription at a time', async () => {
		const host = fakeHost()
		const drafts: string[] = []
		const live = createLiveTranscript({ transcribe: host.transcribe, onDraft: (text) => drafts.push(text) })

		live.push(seconds(0.5))
		expect(host.calls).toHaveLength(0)
		live.push(seconds(0.5))
		expect(host.calls).toHaveLength(1)
		live.push(seconds(1))
		expect(host.calls).toHaveLength(1)

		host.calls[0]?.resolve('hello')
		await tick()
		expect(drafts).toEqual(['hello'])
		expect(host.calls[1]?.seconds).toBe(2)
	})

	test('settles long audio at a quiet point and keeps its text', async () => {
		const host = fakeHost()
		const drafts: string[] = []
		const live = createLiveTranscript({ transcribe: host.transcribe, onDraft: (text) => drafts.push(text) })

		live.push(seconds(1))
		live.push(seconds(12))
		host.calls[0]?.resolve('first')
		await tick()
		const settle = host.calls[1]
		expect(settle?.seconds).toBeLessThan(13)
		settle?.resolve('one two')
		await tick()
		expect(drafts.at(-1)).toBe('one two')
		// The rest after the cut is drafted next, on its own.
		const rest = host.calls[2]
		expect(rest?.seconds).toBeLessThan(13 - (settle?.seconds ?? 0) + 0.01)

		const finished = live.finish()
		rest?.resolve('three draft')
		await tick()
		expect(drafts.at(-1)).toBe('one two')
		host.calls[3]?.resolve('three')
		expect(await finished).toBe('one two three')
	})

	test('finish waits for a draft in flight and transcribes everything still pending', async () => {
		const host = fakeHost()
		const drafts: string[] = []
		const live = createLiveTranscript({ transcribe: host.transcribe, onDraft: (text) => drafts.push(text) })

		live.push(seconds(1))
		const finished = live.finish()
		host.calls[0]?.resolve('draft')
		await tick()
		expect(drafts).toEqual([])
		expect(host.calls[1]?.seconds).toBe(1)
		host.calls[1]?.resolve('final')
		expect(await finished).toBe('final')
	})

	test('cancel drops later drafts', async () => {
		const host = fakeHost()
		const drafts: string[] = []
		const live = createLiveTranscript({ transcribe: host.transcribe, onDraft: (text) => drafts.push(text) })

		live.push(seconds(1))
		live.cancel()
		host.calls[0]?.resolve('late')
		await tick()
		live.push(seconds(1))
		expect(drafts).toEqual([])
		expect(host.calls).toHaveLength(1)
	})
})
