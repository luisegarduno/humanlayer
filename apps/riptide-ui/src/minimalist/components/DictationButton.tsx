import { useNavigate } from '@tanstack/react-router'
import { LoaderCircle, Mic, Square } from 'lucide-react'
import type { RefObject } from 'react'

import { useDictation } from '@/hooks/useDictation'
import { insertDictatedText } from '@/minimalist/lib/dictation'

/**
 * The microphone in the composer bar, in the desktop app only. Press to record, press again to
 * stop; the transcript lands at the caret. Speech is transcribed on this device.
 */
export function DictationButton({
	value,
	onChange,
	textarea,
	disabled,
}: {
	value: string
	onChange: (value: string) => void
	textarea: RefObject<HTMLTextAreaElement | null>
	disabled: boolean
}) {
	const navigate = useNavigate()
	const dictation = useDictation({
		onText: (text) => {
			const element = textarea.current
			const { value: next, caret } = insertDictatedText(
				value,
				text,
				element?.selectionStart ?? value.length,
				element?.selectionEnd ?? value.length,
			)
			onChange(next)
			requestAnimationFrame(() => {
				element?.focus()
				element?.setSelectionRange(caret, caret)
			})
		},
	})

	if (dictation.needsModel)
		return (
			<button
				type="button"
				className="iconbtn"
				title="Download a speech model in settings to dictate"
				aria-label="Set up dictation"
				disabled={disabled}
				onClick={() => void navigate({ to: '/settings/general', hash: 'dictation' })}
			>
				<Mic className="i sm" strokeWidth={1.6} />
			</button>
		)
	if (!dictation.available) return null

	const { phase } = dictation
	const label = phase === 'recording' ? 'Stop dictation' : phase === 'transcribing' ? 'Transcribing…' : 'Dictate'
	return (
		<>
			{dictation.error ? (
				<span className="muted dictation-error" role="alert" title={dictation.error}>
					{dictation.error}
				</span>
			) : null}
			<button
				type="button"
				className={`iconbtn dictation${phase === 'recording' ? ' recording' : ''}`}
				style={phase === 'recording' ? { ['--level' as string]: dictation.level.toFixed(2) } : undefined}
				title={label}
				aria-label={label}
				aria-pressed={phase === 'recording'}
				disabled={disabled || phase === 'starting' || phase === 'transcribing'}
				onClick={() => {
					dictation.clearError()
					dictation.toggle()
				}}
				onKeyDown={(event) => {
					if (event.key === 'Escape' && phase === 'recording') {
						event.preventDefault()
						event.stopPropagation()
						dictation.cancel()
					}
				}}
			>
				{phase === 'transcribing' || phase === 'starting' ? (
					<LoaderCircle className="i sm spin" strokeWidth={1.6} />
				) : phase === 'recording' ? (
					<Square className="i sm" fill="currentColor" />
				) : (
					<Mic className="i sm" strokeWidth={1.6} />
				)}
			</button>
		</>
	)
}
