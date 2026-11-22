import { Label } from '@humanlayer/ui/components/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@humanlayer/ui/components/select'
import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'

import { AllowedModelsButton, AllowedModelsDialogPure } from './AllowedModelsDialogPure'

const CLAUDE_CODE_MODELS = [
	{ value: 'fable-5-2', label: 'Fable 5.2' },
	{ value: 'opus', label: 'Opus 5.5' },
	{ value: 'sonnet', label: 'Sonnet 5.5' },
	{ value: 'haiku', label: 'Haiku 5.5' },
	{ value: 'claude-opus-4-8', label: 'Opus 4.8' },
]

const meta = {
	title: 'Settings/AllowedModelsDialogPure',
	component: AllowedModelsDialogPure,
	parameters: { layout: 'centered' },
	args: {
		open: true,
		agentLabel: 'Claude Code',
		options: CLAUDE_CODE_MODELS,
		defaultModel: 'opus',
		disabledModels: [],
		onToggleModel: () => {},
		onCancel: () => {},
		onSave: () => {},
	},
} satisfies Meta<typeof AllowedModelsDialogPure>

export default meta
type Story = StoryObj<typeof meta>

export const AllAllowed: Story = {}

export const SomeTurnedOff: Story = {
	args: { disabledModels: ['haiku', 'claude-opus-4-8'] },
}

function AllowedModelsDialogShellDemo() {
	const [open, setOpen] = useState(false)
	const [saved, setSaved] = useState<ReadonlyArray<string>>(['claude-opus-4-8'])
	const [draft, setDraft] = useState<ReadonlyArray<string>>(saved)

	return (
		<div className="flex items-center gap-4">
			<Label htmlFor="shell-demo-model" className="w-28 shrink-0 text-sm text-muted-foreground">
				Default Model
			</Label>
			<Select value="opus">
				<SelectTrigger id="shell-demo-model" className="w-[180px]">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{CLAUDE_CODE_MODELS.map((option) => (
						<SelectItem key={option.value} value={option.value}>
							{option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<AllowedModelsButton
				allowedCount={CLAUDE_CODE_MODELS.length - saved.length}
				totalCount={CLAUDE_CODE_MODELS.length}
				onClick={() => {
					setDraft(saved)
					setOpen(true)
				}}
			/>
			<AllowedModelsDialogPure
				open={open}
				agentLabel="Claude Code"
				options={CLAUDE_CODE_MODELS}
				defaultModel="opus"
				disabledModels={draft}
				onToggleModel={(model, allowed) =>
					setDraft((current) => {
						const rest = current.filter((value) => value !== model)
						return allowed ? rest : [...rest, model]
					})
				}
				onCancel={() => setOpen(false)}
				onSave={() => {
					setSaved(draft)
					setOpen(false)
				}}
			/>
		</div>
	)
}

export const Button: StoryObj<typeof AllowedModelsButton> = {
	render: () => <AllowedModelsButton allowedCount={4} totalCount={5} onClick={() => {}} />,
}

export const ShellDemo: StoryObj = {
	name: 'Shell Demo — Settings row, open, toggle, save',
	render: () => <AllowedModelsDialogShellDemo />,
}
