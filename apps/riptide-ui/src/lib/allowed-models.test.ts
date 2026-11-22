import { describe, expect, test } from 'vitest'

import { allowedModelsGroupFor, allowModel, filterAllowedModelOptions } from '@/lib/allowed-models'

const options = [
	{ value: 'opus', label: 'Opus' },
	{ value: 'sonnet', label: 'Sonnet' },
	{ value: 'haiku', label: 'Haiku' },
]
const claude = { agent: 'claude', provider: 'anthropic' } as const

describe('allowedModelsGroupFor', () => {
	test('maps Claude Code and both Codex backends to their settings cards', () => {
		expect(allowedModelsGroupFor(claude)).toBe('claude')
		expect(allowedModelsGroupFor({ agent: 'codelayer', provider: 'codex' })).toBe('codex')
		expect(allowedModelsGroupFor({ agent: 'fold', provider: 'codex' })).toBe('codex')
		expect(allowedModelsGroupFor({ agent: 'fold', provider: 'xai' })).toBeNull()
	})
})

describe('filterAllowedModelOptions', () => {
	test('drops turned-off models for the matching group only', () => {
		const disabled = { claude: ['sonnet'] }
		expect(filterAllowedModelOptions(options, claude, disabled).map((o) => o.value)).toEqual(['opus', 'haiku'])
		expect(filterAllowedModelOptions(options, { agent: 'codelayer', provider: 'codex' }, disabled)).toBe(options)
	})

	test('keeps a model that is still selected', () => {
		const result = filterAllowedModelOptions(options, claude, { claude: ['sonnet'] }, ['sonnet'])
		expect(result.map((o) => o.value)).toEqual(['opus', 'sonnet', 'haiku'])
	})

	test('never leaves the picker empty', () => {
		expect(filterAllowedModelOptions(options, claude, { claude: ['opus', 'sonnet', 'haiku'] })).toBe(options)
	})
})

describe('allowModel', () => {
	test('removes the model from its group and leaves other groups alone', () => {
		expect(allowModel({ claude: ['opus', 'haiku'], codex: ['opus'] }, 'claude', 'opus')).toEqual({
			claude: ['haiku'],
			codex: ['opus'],
		})
	})

	test('returns the same object when the model is already allowed', () => {
		const disabled = { claude: ['haiku'] }
		expect(allowModel(disabled, 'claude', 'opus')).toBe(disabled)
	})
})
