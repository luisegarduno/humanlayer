import { describe, expect, test } from 'vitest'

import { isTerminalToggleKey } from './terminalToggleKey'

const press = (init: Partial<KeyboardEvent> = {}) => ({
	type: 'keydown',
	key: 'j',
	ctrlKey: false,
	metaKey: false,
	altKey: false,
	shiftKey: false,
	...init,
})

describe('isTerminalToggleKey', () => {
	test('matches Ctrl+J off a Mac', () => {
		expect(isTerminalToggleKey(press({ ctrlKey: true }), 'Linux x86_64')).toBe(true)
		expect(isTerminalToggleKey(press({ ctrlKey: true }), 'Win32')).toBe(true)
	})

	test('leaves Ctrl+J to the shell on a Mac', () => {
		expect(isTerminalToggleKey(press({ ctrlKey: true }), 'MacIntel')).toBe(false)
	})

	test('ignores other keys, modifiers, and keyup', () => {
		expect(isTerminalToggleKey(press(), 'Linux x86_64')).toBe(false)
		expect(isTerminalToggleKey(press({ ctrlKey: true, shiftKey: true }), 'Linux x86_64')).toBe(false)
		expect(isTerminalToggleKey(press({ ctrlKey: true, altKey: true }), 'Linux x86_64')).toBe(false)
		expect(isTerminalToggleKey(press({ ctrlKey: true, key: 'k' }), 'Linux x86_64')).toBe(false)
		expect(isTerminalToggleKey(press({ ctrlKey: true, type: 'keyup' }), 'Linux x86_64')).toBe(false)
	})
})
