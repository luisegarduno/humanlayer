import { afterEach, describe, expect, test } from 'vitest'

import { documentHasTextSelection } from './text-selection'

afterEach(() => {
	document.getSelection()?.removeAllRanges()
	document.body.innerHTML = ''
})

describe('documentHasTextSelection', () => {
	test('is false with nothing selected', () => {
		document.body.innerHTML = '<p>The agent replied.</p>'
		expect(documentHasTextSelection()).toBe(false)
	})

	test('is true when text in the page is selected', () => {
		document.body.innerHTML = '<p id="reply">The agent replied.</p>'
		const range = document.createRange()
		range.selectNodeContents(document.getElementById('reply')!)
		document.getSelection()!.addRange(range)
		expect(documentHasTextSelection()).toBe(true)
	})

	test('is false for a collapsed caret', () => {
		document.body.innerHTML = '<p id="reply">The agent replied.</p>'
		const range = document.createRange()
		range.setStart(document.getElementById('reply')!.firstChild!, 3)
		range.collapse(true)
		document.getSelection()!.addRange(range)
		expect(documentHasTextSelection()).toBe(false)
	})

	test('is true when text inside the focused textarea is selected', () => {
		document.body.innerHTML = '<textarea id="prompt">fix the bug</textarea>'
		const textarea = document.getElementById('prompt') as HTMLTextAreaElement
		textarea.focus()
		textarea.setSelectionRange(0, 3)
		expect(documentHasTextSelection()).toBe(true)
		textarea.setSelectionRange(3, 3)
		expect(documentHasTextSelection()).toBe(false)
	})
})
