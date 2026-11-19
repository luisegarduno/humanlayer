import type { DictationModel } from '@humanlayer/riptide-electron-rpc'
import { describe, expect, test } from 'vitest'

import { activeDictationModel } from './active-model'
import { floatsToPcm16 } from './pcm16'

const model = (id: string, installed: boolean): DictationModel => ({
	id,
	name: id,
	description: '',
	sizeBytes: 1,
	languages: ['en'],
	installed,
})

describe('activeDictationModel', () => {
	test('uses the chosen model when it is installed', () => {
		expect(activeDictationModel([model('a', true), model('b', true)], 'b')?.id).toBe('b')
	})

	test('falls back to the first installed model', () => {
		expect(activeDictationModel([model('a', false), model('b', true)], 'a')?.id).toBe('b')
		expect(activeDictationModel([model('a', true)], null)?.id).toBe('a')
	})

	test('has none when nothing is installed', () => {
		expect(activeDictationModel([model('a', false)], 'a')).toBeUndefined()
	})
})

describe('floatsToPcm16', () => {
	test('writes clamped little-endian samples across chunks', () => {
		const bytes = floatsToPcm16([new Float32Array([0, 1]), new Float32Array([-1, 2])])
		const view = new DataView(bytes.buffer)
		expect([0, 2, 4, 6].map((offset) => view.getInt16(offset, true))).toEqual([0, 32_767, -32_768, 32_767])
	})
})
