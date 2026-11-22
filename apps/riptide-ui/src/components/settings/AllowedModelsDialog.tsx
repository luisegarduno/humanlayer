import { useHotkeys } from '@humanlayer/react-hotkeys-hook'
import { Badge } from '@humanlayer/ui/components/badge'
import { Button } from '@humanlayer/ui/components/button'
import { Checkbox } from '@humanlayer/ui/components/checkbox'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@humanlayer/ui/components/dialog'
import { Field, FieldLabel } from '@humanlayer/ui/components/field'
import { KeyboardShortcut } from '@humanlayer/ui/components/keyboard-shortcut'
import { useCallback, useState } from 'react'

import { HotkeyScopeBoundary } from '@/components/HotkeyScopeBoundary'
import { HOTKEY_SCOPES } from '@/hooks/hotkeys/scopes'

const SHADOW_SCOPES = [HOTKEY_SCOPES.SETTINGS, HOTKEY_SCOPES.ROOT] as const

type ModelOption = { readonly value: string; readonly label: string }

export interface AllowedModelsDialogProps {
	readonly agentLabel: string
	readonly options: ReadonlyArray<ModelOption>
	/** Always allowed: the checkbox is locked on. */
	readonly defaultModel: string
	readonly disabledModels: ReadonlyArray<string>
	readonly onClose: () => void
	/** Receives the full disabled list, keeping entries for models this host does not list. */
	readonly onSave: (disabledModels: string[]) => void
}

/**
 * Choose which of an agent's models the prompt-bar model pickers list. Mounted only while open,
 * so the checkboxes start from the saved list each time.
 */
export function AllowedModelsDialog({
	agentLabel,
	options,
	defaultModel,
	disabledModels,
	onClose,
	onSave,
}: AllowedModelsDialogProps) {
	const [disabled, setDisabled] = useState(() => new Set(disabledModels))
	const allowedCount = options.filter((option) => !disabled.has(option.value)).length

	const toggle = (model: string, allowed: boolean) => {
		setDisabled((current) => {
			const next = new Set(current)
			if (allowed) next.delete(model)
			else next.add(model)
			return next
		})
	}

	const save = useCallback(() => {
		onSave([...disabled].filter((model) => model !== defaultModel))
		onClose()
	}, [disabled, defaultModel, onSave, onClose])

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
			<Dialog open onOpenChange={(open) => !open && onClose()}>
				<DialogContent
					onEscapeKeyDown={(event) => event.preventDefault()}
					onPointerDownOutside={(event) => event.preventDefault()}
				>
					<DialogHeader>
						<DialogTitle>Allowed {agentLabel} models</DialogTitle>
						<DialogDescription>
							Choose the models the model picker shows when you start a task or session, or switch models
							in a session. The default model is always shown.
						</DialogDescription>
					</DialogHeader>
					<div className="max-h-80 space-y-2 overflow-y-auto">
						{options.map((option) => {
							const id = `allowed-model-${option.value}`
							const isDefault = option.value === defaultModel
							return (
								<Field key={option.value} orientation="horizontal" className="w-auto gap-2">
									<Checkbox
										id={id}
										checked={isDefault || !disabled.has(option.value)}
										disabled={isDefault}
										onCheckedChange={(checked) => toggle(option.value, checked === true)}
									/>
									<FieldLabel htmlFor={id} className="cursor-pointer uppercase">
										{option.label}
									</FieldLabel>
									{isDefault && <Badge variant="secondary">Default</Badge>}
								</Field>
							)
						})}
					</div>
					<p className="text-xs text-muted-foreground">
						{allowedCount} of {options.length} shown
					</p>
					<DialogFooter className="flex justify-end gap-2 sm:justify-end">
						<Button variant="secondary" onClick={onClose}>
							Cancel
							<KeyboardShortcut size="xs" className="ml-1">
								Esc
							</KeyboardShortcut>
						</Button>
						<Button onClick={save}>
							Save
							<KeyboardShortcut size="xs" className="ml-1">
								{navigator.platform.toLowerCase().includes('mac') ? '⌘+Enter' : 'Ctrl+Enter'}
							</KeyboardShortcut>
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</HotkeyScopeBoundary>
	)
}
