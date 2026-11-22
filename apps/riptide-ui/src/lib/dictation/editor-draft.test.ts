import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { afterEach, describe, expect, it } from 'vitest'

import { createEditorDraft, toEditorContent } from './editor-draft'

const editors: Editor[] = []
afterEach(() => {
	for (const editor of editors.splice(0)) editor.destroy()
})

function editorWith(html: string, caret: number) {
	const editor = new Editor({ extensions: [StarterKit], content: html })
	editor.commands.setTextSelection(caret)
	editors.push(editor)
	return editor
}

describe('createEditorDraft', () => {
	it('replaces each draft in place at the caret, with a space after a word', () => {
		const editor = editorWith('<p>fix the</p>', 8)
		const draft = createEditorDraft(editor, () => true)
		draft.show('login')
		expect(editor.getText()).toBe('fix the login')
		draft.show('login button')
		expect(editor.getText()).toBe('fix the login button')
	})

	it('follows edits made before the draft and clears to where it began', () => {
		const editor = editorWith('<p>bug</p>', 4)
		const draft = createEditorDraft(editor, () => true)
		draft.show('here')
		editor.chain().insertContentAt(1, 'a ').run()
		draft.show('here now')
		expect(editor.getText()).toBe('a bug here now')
		const start = draft.clear()
		expect(editor.getText()).toBe('a bug')
		expect(start).toBe(6)
	})

	it('keeps drafts out of undo history', () => {
		const editor = editorWith('<p>keep</p>', 5)
		const draft = createEditorDraft(editor, () => true)
		draft.show('draft')
		draft.clear()
		editor.commands.undo()
		expect(editor.getText()).toBe('keep')
	})

	it('writes nothing when the editor may not be changed', () => {
		const editor = editorWith('<p>shared</p>', 7)
		const draft = createEditorDraft(editor, () => false)
		draft.show('hello')
		expect(editor.getText()).toBe('shared')
		expect(draft.clear()).toBeNull()
	})
})

describe('toEditorContent', () => {
	it('turns spoken line breaks into hard breaks', () => {
		const editor = editorWith('<p>Fix the bug.</p>', 13)
		editor.commands.insertContent(toEditorContent('\nThen test.'))
		expect(editor.getHTML()).toBe('<p>Fix the bug.<br>Then test.</p>')
	})

	it('keeps plain text as it is', () => {
		expect(toEditorContent('hello')).toBe('hello')
	})
})
