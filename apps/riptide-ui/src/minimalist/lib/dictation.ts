import { ATTACHES_TO_PREVIOUS } from '@/lib/dictation/spoken-symbols'

/**
 * Puts dictated text in place of the selection, adding a space on either side when it would
 * otherwise run into a word. Returns the new value and where the caret goes.
 */
export function insertDictatedText(
	value: string,
	text: string,
	selectionStart: number,
	selectionEnd: number,
): { value: string; caret: number } {
	const before = value.slice(0, selectionStart)
	const after = value.slice(selectionEnd)
	const lead = before.length > 0 && !/\s$/.test(before) && !ATTACHES_TO_PREVIOUS.test(text) ? ' ' : ''
	const trail = after.length > 0 && !/^\s/.test(after) && !/[\s([{]$/.test(text) ? ' ' : ''
	const inserted = `${lead}${text}${trail}`
	return { value: `${before}${inserted}${after}`, caret: before.length + lead.length + text.length }
}
