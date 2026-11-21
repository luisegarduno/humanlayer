import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { installOvertypeGuard, uninstallOvertypeGuard } from './overtype-guard'

function press(target: HTMLElement, init: KeyboardEventInit): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
	target.dispatchEvent(event)
	return event
}

describe('overtype guard', () => {
	let editor: HTMLDivElement
	let textarea: HTMLTextAreaElement

	beforeEach(() => {
		installOvertypeGuard()
		editor = document.createElement('div')
		editor.contentEditable = 'true'
		textarea = document.createElement('textarea')
		document.body.append(editor, textarea)
	})

	afterEach(() => {
		uninstallOvertypeGuard()
		editor.remove()
		textarea.remove()
	})

	test('cancels a bare Insert in a rich-text editor and a textarea', () => {
		// jsdom does not compute isContentEditable, so report it as a browser would.
		Object.defineProperty(editor, 'isContentEditable', { value: true })
		expect(press(editor, { key: 'Insert' }).defaultPrevented).toBe(true)
		expect(press(textarea, { key: 'Insert' }).defaultPrevented).toBe(true)
	})

	test('keeps Shift+Insert paste and Ctrl+Insert copy', () => {
		expect(press(textarea, { key: 'Insert', shiftKey: true }).defaultPrevented).toBe(false)
		expect(press(textarea, { key: 'Insert', ctrlKey: true }).defaultPrevented).toBe(false)
	})

	test('leaves other keys and the terminal alone', () => {
		expect(press(textarea, { key: 'a' }).defaultPrevented).toBe(false)
		const terminal = document.createElement('div')
		terminal.className = 'xterm'
		const helper = document.createElement('textarea')
		terminal.append(helper)
		document.body.append(terminal)
		expect(press(helper, { key: 'Insert' }).defaultPrevented).toBe(false)
		terminal.remove()
	})
})
