import { describe, expect, test } from 'vitest'

import { applySpokenSymbols, DEFAULT_SPOKEN_SYMBOLS, mergeSpokenSymbols } from './spoken-symbols'

const apply = (text: string) => applySpokenSymbols(text, DEFAULT_SPOKEN_SYMBOLS)

describe('applySpokenSymbols', () => {
	test('joins paths and file names', () => {
		expect(apply('open src slash app slash main dot ts')).toBe('open src/app/main.ts')
		expect(apply('cd tilde slash code')).toBe('cd ~/code')
		expect(apply('dot dot slash utils')).toBe('../utils')
		expect(apply('run bun dash dash watch')).toBe('run bun --watch')
	})

	test('attaches punctuation to the word before', () => {
		expect(apply('first comma then second period')).toBe('first, then second.')
		expect(apply('is it done question mark')).toBe('is it done?')
	})

	test('wraps brackets and quotes around their contents', () => {
		expect(apply('call foo open paren bar close paren')).toBe('call foo (bar)')
		expect(apply('say quote hello there quote now')).toBe('say "hello there" now')
		expect(apply('run backtick bun test backtick')).toBe('run `bun test`')
	})

	test('keeps spaces around operators', () => {
		expect(apply('a plus sign b equals sign c')).toBe('a + b = c')
	})

	test('ignores the case and punctuation the model adds', () => {
		expect(apply('Src Slash app.')).toBe('Src/app.')
		expect(apply('Hello, comma, world. Period.')).toBe('Hello, world.')
		expect(apply('Fix the bug, period.')).toBe('Fix the bug.')
		expect(apply('Fix the bug. New line. Then test.')).toBe('Fix the bug.\nThen test.')
	})

	test('leaves other words alone', () => {
		expect(apply('the slashed price')).toBe('the slashed price')
		expect(apply('')).toBe('')
	})
})

describe('mergeSpokenSymbols', () => {
	test('adds custom words and overrides built-in ones', () => {
		const symbols = mergeSpokenSymbols([
			{ phrase: 'fat arrow', symbol: '=>', spacing: 'spaced' },
			{ phrase: 'Dot', symbol: '·', spacing: 'spaced' },
		])
		expect(applySpokenSymbols('x fat arrow y dot z', symbols)).toBe('x => y · z')
	})

	test('an empty symbol turns a built-in word off', () => {
		const symbols = mergeSpokenSymbols([{ phrase: 'period', symbol: '', spacing: 'spaced' }])
		expect(applySpokenSymbols('a long period of time', symbols)).toBe('a long period of time')
	})
})
