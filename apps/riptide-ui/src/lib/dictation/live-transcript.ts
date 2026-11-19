import { DICTATION_SAMPLE_RATE } from '@humanlayer/riptide-electron-rpc'

/** New audio needed before the next draft, so drafts arrive about once a second. */
const DRAFT_STEP = Math.round(DICTATION_SAMPLE_RATE * 0.8)
/** Audio longer than this is settled up to a quiet point, so each draft stays quick to redo. */
const SETTLE_AFTER = DICTATION_SAMPLE_RATE * 12
const WINDOW = DICTATION_SAMPLE_RATE / 10 // 100 ms

export interface LiveTranscript {
	/** Adds recorded samples. Drafts follow as the host keeps up. */
	readonly push: (samples: Float32Array) => void
	/** Transcribes what is left and resolves with the whole text. */
	readonly finish: () => Promise<string>
	/** Stops drafting and drops the result. */
	readonly cancel: () => void
}

/** The middle of the quietest 100 ms window in the last 30% of `pcm`, so a cut rarely lands inside a word. */
export function quietCut(pcm: Float32Array): number {
	const searchFrom = Math.floor(pcm.length * 0.7)
	let cut = pcm.length
	let quietest = Number.POSITIVE_INFINITY
	for (let at = searchFrom; at + WINDOW <= pcm.length; at += WINDOW / 2) {
		let energy = 0
		for (let i = at; i < at + WINDOW; i++) energy += (pcm[i] ?? 0) ** 2
		if (energy < quietest) {
			quietest = energy
			cut = at + WINDOW / 2
		}
	}
	return cut
}

export function joinText(...parts: ReadonlyArray<string>): string {
	return parts
		.map((part) => part.trim())
		.filter(Boolean)
		.join(' ')
}

/**
 * Turns a recording into text while it is still going. The audio not yet settled is transcribed
 * again each time enough new speech arrives, and `onDraft` receives the text so far. Once that
 * audio passes 12 seconds, the part before a quiet point is settled and only the rest is redone.
 * One transcription runs at a time, so drafts slow down on a slow host instead of piling up.
 */
export function createLiveTranscript({
	transcribe,
	onDraft,
}: {
	transcribe: (samples: Float32Array) => Promise<string>
	onDraft: (text: string) => void
}): LiveTranscript {
	let pending = new Float32Array(0)
	let settled = ''
	let draftedLength = 0
	let running: Promise<void> | null = null
	let stopped = false
	let cancelled = false

	const append = (samples: Float32Array) => {
		const next = new Float32Array(pending.length + samples.length)
		next.set(pending)
		next.set(samples, pending.length)
		pending = next
	}

	const draft = async () => {
		if (pending.length > SETTLE_AFTER) {
			const cut = quietCut(pending)
			const text = await transcribe(pending.slice(0, cut))
			// A finish that waits on this still uses the settled part; only a cancel drops it.
			if (cancelled) return
			settled = joinText(settled, text)
			// Samples pushed while the host was busy were appended after the cut, so they stay.
			pending = pending.slice(cut)
			draftedLength = 0
			if (!stopped) onDraft(settled)
			return
		}
		const snapshot = pending.slice()
		const text = await transcribe(snapshot)
		if (stopped) return
		draftedLength = snapshot.length
		onDraft(joinText(settled, text))
	}

	const next = () => {
		if (running || stopped || pending.length - draftedLength < DRAFT_STEP) return
		running = draft()
			// A failed draft only delays the text; the final pass reports errors.
			.catch(() => {})
			.finally(() => {
				running = null
				next()
			})
	}

	return {
		push: (samples) => {
			if (stopped || samples.length === 0) return
			append(samples)
			next()
		},
		finish: async () => {
			const inFlight = running
			stopped = true
			await inFlight
			const rest = pending.length ? await transcribe(pending) : ''
			return joinText(settled, rest)
		},
		cancel: () => {
			stopped = true
			cancelled = true
			pending = new Float32Array(0)
		},
	}
}
