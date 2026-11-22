import type { ModelSelection } from '@/lib/model-registry'

/** The coding-agent cards in settings that each keep their own list of allowed models. */
export type AllowedModelsGroup = 'claude' | 'codex'

/**
 * Models switched off per group. Recording the switched-off ones, not the allowed ones, keeps a
 * model that a host reports later visible until someone turns it off.
 */
export type DisabledModels = Partial<Record<AllowedModelsGroup, readonly string[]>>

/** Which settings card governs a picker: Claude Code, or Codex under CodeLayer or Fold. */
export function allowedModelsGroupFor(selection: ModelSelection): AllowedModelsGroup | null {
	if (selection.agent === 'claude') return 'claude'
	if (selection.provider === 'codex' && (selection.agent === 'codelayer' || selection.agent === 'fold')) {
		return 'codex'
	}
	return null
}

/**
 * The picker options left after removing switched-off models. `keep` names models that stay
 * listed regardless, such as the one a session already runs, so a picker never loses its current
 * value. When every option would be removed, the full list comes back instead of an empty picker.
 */
export function filterAllowedModelOptions<Option extends { readonly value: string }>(
	options: ReadonlyArray<Option>,
	selection: ModelSelection,
	disabledModels: DisabledModels,
	keep: ReadonlyArray<string | null | undefined> = [],
): ReadonlyArray<Option> {
	const group = allowedModelsGroupFor(selection)
	const disabled = group ? disabledModels[group] : undefined
	if (!disabled || disabled.length === 0) return options
	const hidden = new Set(disabled)
	for (const model of keep) if (model) hidden.delete(model)
	const allowed = options.filter((option) => !hidden.has(option.value))
	return allowed.length > 0 ? allowed : options
}

/** `disabledModels` with `model` allowed again in `group`; the same object when nothing changes. */
export function allowModel(disabledModels: DisabledModels, group: AllowedModelsGroup, model: string): DisabledModels {
	const disabled = disabledModels[group]
	if (!disabled?.includes(model)) return disabledModels
	return { ...disabledModels, [group]: disabled.filter((value) => value !== model) }
}
