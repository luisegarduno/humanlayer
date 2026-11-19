import { describe, expect, test } from 'vitest'

import { insertDictatedText } from './dictation'

describe('insertDictatedText', () => {
	test('fills an empty box', () => {
		expect(insertDictatedText('', 'Hello there', 0, 0)).toEqual({ value: 'Hello there', caret: 11 })
	})

	test('adds a space after existing words', () => {
		expect(insertDictatedText('Fix the', 'login bug', 7, 7)).toEqual({ value: 'Fix the login bug', caret: 17 })
	})

	test('spaces both sides when inserted mid-sentence', () => {
		expect(insertDictatedText('Fix bug', 'the login', 3, 3)).toEqual({ value: 'Fix the login bug', caret: 13 })
	})

	test('replaces the selection', () => {
		expect(insertDictatedText('Fix the bug', 'crash', 8, 11)).toEqual({ value: 'Fix the crash', caret: 13 })
	})
})
