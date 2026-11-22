import { useHotkeys } from '@humanlayer/react-hotkeys-hook'
import { useCallback, useState } from 'react'

import { HotkeyScopeBoundary } from '@/components/HotkeyScopeBoundary'
import { HOTKEY_SCOPES } from '@/hooks/hotkeys/scopes'

import { type AllowedModelOption, AllowedModelsDialogPure } from './AllowedModelsDialogPure'

const SHADOW_SCOPES = [HOTKEY_SCOPES.SETTINGS, HOTKEY_SCOPES.ROOT] as const

export interface WiredAllowedModelsDialogProps {
	readonly agentLabel: string
	readonly options: ReadonlyArray<AllowedModelOption>
	readonly defaultModel: string
	readonly disabledModels: ReadonlyArray<string>
	readonly onClose: () => void
	/** Receives the full disabled list, keeping entries for models this host does not list. */
	readonly onSave: (disabledModels: string[]) => void
}

/**
 * Owns the unsaved checkbox state and the dialog's hotkeys. Mounted only while open, so the
 * checkboxes start from the saved list each time.
 */
export function WiredAllowedModelsDialog({
	agentLabel,
	options,
	defaultModel,
	disabledModels,
	onClose,
	onSave,
}: WiredAllowedModelsDialogProps) {
	const [draft, setDraft] = useState<ReadonlyArray<string>>(disabledModels)

	const toggleModel = (model: string, allowed: boolean) => {
		setDraft((current) => {
			const rest = current.filter((value) => value !== model)
			return allowed ? rest : [...rest, model]
		})
	}

	const save = useCallback(() => {
		onSave(draft.filter((model) => model !== defaultModel))
		onClose()
	}, [draft, defaultModel, onSave, onClose])

	useHotkeys(
		'mod+enter',
		(event) => {
			event.preventDefault()
			event.stopPropagation()
			save()
		},
		{ enableOnFormTags: true, scopes: [HOTKEY_SCOPES.ALLOWED_MODELS_DIALOG] },
		[save],
	)
	useHotkeys(
		'escape',
		(event) => {
			event.preventDefault()
			event.stopPropagation()
			onClose()
		},
		{ enableOnFormTags: true, scopes: [HOTKEY_SCOPES.ALLOWED_MODELS_DIALOG] },
		[onClose],
	)

	return (
		<HotkeyScopeBoundary
			scope={HOTKEY_SCOPES.ALLOWED_MODELS_DIALOG}
			isActive={true}
			rootScopeDisabled={true}
			shadowScopes={SHADOW_SCOPES}
			componentName="AllowedModelsDialog"
		>
			<AllowedModelsDialogPure
				open
				agentLabel={agentLabel}
				options={options}
				defaultModel={defaultModel}
				disabledModels={draft}
				onToggleModel={toggleModel}
				onCancel={onClose}
				onSave={save}
			/>
		</HotkeyScopeBoundary>
	)
}
