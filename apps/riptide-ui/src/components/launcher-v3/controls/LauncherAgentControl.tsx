import {
	AGENT_PICKER_MENU_ITEM_CLASS as MENU_ITEM_CLASS,
	AGENT_PICKER_MENU_LABEL_CLASS as MENU_LABEL_CLASS,
	AgentPickerTrigger,
} from '@humanlayer/ui/components/agent-picker'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from '@humanlayer/ui/components/dropdown-menu'
import { EffortSelector } from '@humanlayer/ui/components/effort-selector'
import { FastModeToggle } from '@humanlayer/ui/components/fast-mode-toggle'
import type { AgentOption } from '@humanlayer/ui/constants/agents'
import type { ProviderOption } from '@humanlayer/ui/constants/providers'

export interface LauncherAgentModelOption {
	value: string
	label: string
	effortLevels: readonly string[]
	defaultEffort: string | null
}

export interface LauncherAgentProviderOption {
	agent: AgentOption
	agentLabel: string
	provider: ProviderOption
	models: readonly LauncherAgentModelOption[]
}

export interface LauncherAgentSelection {
	agent: AgentOption
	provider: ProviderOption
	model: string
	effort: string | null
}

export interface LauncherAgentControlProps extends LauncherAgentSelection {
	options: readonly LauncherAgentProviderOption[]
	fastMode: boolean
	fastModeSupported: boolean
	disabled?: boolean
	onSelectAgentSettings: (selection: LauncherAgentSelection) => void
	onFastModeChange: (enabled: boolean) => void
	onBlur: () => void
}

const providerKey = (agent: AgentOption, provider: ProviderOption) => `${agent}:${provider}`

export function LauncherAgentControl({
	agent,
	provider,
	model,
	effort,
	options,
	fastMode,
	fastModeSupported,
	disabled = false,
	onSelectAgentSettings,
	onFastModeChange,
	onBlur,
}: LauncherAgentControlProps) {
	const selectedAgent = options.find((option) => option.agent === agent && option.provider === provider)
	const selectedModel = selectedAgent?.models.find((option) => option.value === model)
	const effortLevels = selectedModel?.effortLevels ?? []
	const models = selectedAgent?.models ?? []

	const selectModelWithDefaultEffort = (agentOption: LauncherAgentProviderOption, nextModel: string) => {
		const modelOption = agentOption.models.find((option) => option.value === nextModel)
		onSelectAgentSettings({
			agent: agentOption.agent,
			provider: agentOption.provider,
			model: nextModel,
			effort: modelOption?.defaultEffort ?? null,
		})
	}

	return (
		<div className="flex items-center gap-1">
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<AgentPickerTrigger aria-label="Agent" title="Agent (Shift+A)" disabled={disabled} onBlur={onBlur}>
						<span className="truncate">{selectedAgent?.agentLabel ?? agent}</span>
					</AgentPickerTrigger>
				</DropdownMenuTrigger>
				<DropdownMenuContent aria-label="Agent" align="end" className="w-48">
					<DropdownMenuLabel className={MENU_LABEL_CLASS}>Agent</DropdownMenuLabel>
					<DropdownMenuRadioGroup
						value={selectedAgent ? providerKey(agent, provider) : ''}
						onValueChange={(nextKey) => {
							const agentOption = options.find(
								(option) => providerKey(option.agent, option.provider) === nextKey,
							)
							if (agentOption?.models[0])
								selectModelWithDefaultEffort(agentOption, agentOption.models[0].value)
						}}
					>
						{options.map((agentOption) => (
							<DropdownMenuRadioItem
								key={providerKey(agentOption.agent, agentOption.provider)}
								value={providerKey(agentOption.agent, agentOption.provider)}
								className={MENU_ITEM_CLASS}
							>
								{agentOption.agentLabel}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				</DropdownMenuContent>
			</DropdownMenu>
			{models.length > 0 && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<AgentPickerTrigger
							aria-label="Model"
							title="Model (Shift+M)"
							disabled={disabled}
							onBlur={onBlur}
						>
							<span className="truncate">{selectedModel?.label ?? model}</span>
						</AgentPickerTrigger>
					</DropdownMenuTrigger>
					<DropdownMenuContent aria-label="Model" align="end" className="w-56">
						<DropdownMenuLabel className={MENU_LABEL_CLASS}>Model</DropdownMenuLabel>
						<DropdownMenuRadioGroup
							value={model}
							onValueChange={(nextModel) =>
								selectedAgent && selectModelWithDefaultEffort(selectedAgent, nextModel)
							}
						>
							{models.map((modelOption) => (
								<DropdownMenuRadioItem
									key={modelOption.value}
									value={modelOption.value}
									className={MENU_ITEM_CLASS}
								>
									{modelOption.label}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuContent>
				</DropdownMenu>
			)}
			{effortLevels.length > 0 && (
				<EffortSelector
					effort={effort}
					levels={effortLevels}
					defaultEffort={selectedModel?.defaultEffort}
					onEffortChange={(nextEffort) =>
						onSelectAgentSettings({ agent, provider, model, effort: nextEffort })
					}
					title="Reasoning effort (Shift+E)"
					disabled={disabled}
					onBlur={onBlur}
				/>
			)}
			{fastModeSupported && <FastModeToggle enabled={fastMode} onToggle={onFastModeChange} disabled={disabled} />}
		</div>
	)
}
