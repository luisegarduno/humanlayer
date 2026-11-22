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
import { ChevronsUpDown } from 'lucide-react'

export interface AllowedModelOption {
	readonly value: string
	readonly label: string
}

export interface AllowedModelsDialogPureProps {
	readonly open: boolean
	readonly agentLabel: string
	readonly options: ReadonlyArray<AllowedModelOption>
	/** Always allowed: its checkbox is locked on. */
	readonly defaultModel: string
	readonly disabledModels: ReadonlyArray<string>
	readonly onToggleModel: (model: string, allowed: boolean) => void
	readonly onCancel: () => void
	readonly onSave: () => void
}

export interface AllowedModelsButtonProps {
	readonly allowedCount: number
	readonly totalCount: number
	readonly onClick: () => void
}

/**
 * Opens the allowed models dialog. Styled as a picker trigger, like `UserSelector` and
 * `GitHubRepositoryPicker`, but with the neutral border of the select beside it so the row reads
 * as one set of fields.
 */
export function AllowedModelsButton({ allowedCount, totalCount, onClick }: AllowedModelsButtonProps) {
	return (
		<Button
			variant="outline"
			className="group h-9 justify-between gap-2 rounded-md border-input px-3 font-normal normal-case tracking-normal text-foreground shadow-xs hover:bg-input/50 hover:text-foreground dark:bg-input/30"
			onClick={onClick}
		>
			<span>Allowed models</span>
			<span className="text-muted-foreground">
				{allowedCount} of {totalCount}
			</span>
			<ChevronsUpDown className="size-4 text-muted-foreground opacity-50" />
		</Button>
	)
}

/** Checkboxes for which of an agent's models the prompt-bar model pickers list. */
export function AllowedModelsDialogPure({
	open,
	agentLabel,
	options,
	defaultModel,
	disabledModels,
	onToggleModel,
	onCancel,
	onSave,
}: AllowedModelsDialogPureProps) {
	const disabled = new Set(disabledModels)
	const isAllowed = (model: string) => model === defaultModel || !disabled.has(model)
	const allowedCount = options.filter((option) => isAllowed(option.value)).length

	return (
		<Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
			<DialogContent
				onEscapeKeyDown={(event) => event.preventDefault()}
				onPointerDownOutside={(event) => event.preventDefault()}
			>
				<DialogHeader>
					<DialogTitle>Allowed {agentLabel} models</DialogTitle>
					<DialogDescription>
						Choose the models the model picker shows when you start a task or session, or switch models in a
						session. The default model is always shown.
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
									checked={isAllowed(option.value)}
									disabled={isDefault}
									onCheckedChange={(checked) => onToggleModel(option.value, checked === true)}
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
					<Button variant="secondary" onClick={onCancel}>
						Cancel
						<KeyboardShortcut size="xs" className="ml-1">
							Esc
						</KeyboardShortcut>
					</Button>
					<Button onClick={onSave}>
						Save
						<KeyboardShortcut size="xs" className="ml-1">
							{navigator.platform.toLowerCase().includes('mac') ? '⌘+Enter' : 'Ctrl+Enter'}
						</KeyboardShortcut>
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
