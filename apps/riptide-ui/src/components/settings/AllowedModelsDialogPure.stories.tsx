import { Button } from '@humanlayer/ui/components/button'
import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'

import { AllowedModelsDialogPure } from './AllowedModelsDialogPure'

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
	const allowedCount = CLAUDE_CODE_MODELS.length - saved.length

	return (
		<>
			<Button
				variant="outline"
				className="font-normal"
				onClick={() => {
					setDraft(saved)
					setOpen(true)
				}}
			>
				Allowed models
				<span className="text-muted-foreground">
					{allowedCount} of {CLAUDE_CODE_MODELS.length}
				</span>
			</Button>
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
		</>
	)
}

export const ShellDemo: StoryObj = {
	name: 'Shell Demo — Open, toggle, save',
	render: () => <AllowedModelsDialogShellDemo />,
}
