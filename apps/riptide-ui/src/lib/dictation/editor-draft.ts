import type { Editor } from '@tiptap/core'
import type { Transaction } from 'prosemirror-state'

export interface EditorDraft {
	/** Shows `text` in place of the previous draft, at the caret where dictation started. */
	readonly show: (text: string) => void
	/** Removes the draft and returns where it began, or null when nothing was shown. */
	readonly clear: () => number | null
	readonly dispose: () => void
}

/** Adds a space before the text when the position sits right after a word. */
export function withLeadingSpace(editor: Editor, position: number, text: string): string {
	const before = position > 1 ? editor.state.doc.textBetween(position - 1, position, '\n', '\n') : ''
	return before && !/\s/.test(before) ? ` ${text}` : text
}

/**
 * Live dictation text in a rich-text editor. Each draft replaces the last one in a single range that
 * follows other edits around it, and none of them enter undo history: the final text is inserted
 * once by the caller after `clear`, so one undo removes the whole dictation.
 */
export function createEditorDraft(editor: Editor, canWrite: () => boolean): EditorDraft {
	let range: { from: number; to: number } | null = null
	let writing = false

	const follow = ({ transaction }: { transaction: Transaction }) => {
		if (writing || !range || !transaction.docChanged) return
		const from = transaction.mapping.map(range.from, -1)
		const to = transaction.mapping.map(range.to, 1)
		range = from < to ? { from, to } : null
	}
	editor.on('transaction', follow)

	const replace = (from: number, to: number, text: string) => {
		writing = true
		try {
			const transaction = editor.state.tr.setMeta('addToHistory', false)
			if (text) transaction.insertText(text, from, to)
			else transaction.delete(from, to)
			editor.view.dispatch(transaction)
		} finally {
			writing = false
		}
	}

	return {
		show: (text) => {
			if (editor.isDestroyed || !canWrite()) return
			if (!range) {
				if (!text) return
				const from = editor.state.selection.from
				const content = withLeadingSpace(editor, from, text)
				replace(from, editor.state.selection.to, content)
				range = { from, to: from + content.length }
				return
			}
			const leading =
				editor.state.doc.textBetween(range.from, Math.min(range.from + 1, range.to)) === ' ' ? ' ' : ''
			const content = text ? leading + text : ''
			replace(range.from, range.to, content)
			range = content ? { from: range.from, to: range.from + content.length } : null
		},
		clear: () => {
			if (!range || editor.isDestroyed) {
				range = null
				return null
			}
			const { from, to } = range
			range = null
			replace(from, to, '')
			return from
		},
		dispose: () => editor.off('transaction', follow),
	}
}
