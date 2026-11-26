import { AGENT_OPTIONS, launcherProviderForAgent, type AgentOption } from '@humanlayer/ui/constants/agents'
import {
  getModelOptionsForAgentProvider,
  MODEL_OPTIONS,
  type ModelOption,
  modelLabel,
  type ModelPickerOption,
} from '@humanlayer/ui/constants/models'
import type { ProviderOption } from '@humanlayer/ui/constants/providers'
import { cn } from '@humanlayer/ui/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@humanlayer/ui/components/dropdown-menu'
import { type FC, type ReactNode } from 'react'
import { AGENT_PICKER_MENU_ITEM_CLASS, AGENT_PICKER_MENU_LABEL_CLASS, AgentPickerTrigger } from './agent-picker'
import { EffortSelector } from './effort-selector'
import { FastModeToggle } from './fast-mode-toggle'

export type { ModelOption } from '@humanlayer/ui/constants/models'
export type SessionStatus = 'draft' | 'running' | 'ready_for_input' | 'failed' | 'interrupted'
export interface StatusBarAgentOption {
  agent: AgentOption
  provider: ProviderOption
  label: string
}

export interface StatusBarProps {
  status: SessionStatus
  statusText?: string | ReactNode
  statusClassName?: string
  model: ModelOption
  onModelChange: (model: ModelOption) => void
  /** Picker rows from the selected host's runtime catalog; falls back to the bundled list. */
  modelOptions?: ReadonlyArray<ModelPickerOption>
  disabled?: boolean
  /** Controlled open state for the model selector dropdown */
  modelSelectorOpen?: boolean
  /** Callback when the model selector open state changes */
  onModelSelectorOpenChange?: (open: boolean) => void
  /** Current coding agent selection */
  agent?: AgentOption
  /** Callback when agent changes */
  onAgentChange?: (agent: AgentOption) => void
  /** Current provider selection, retained for model filtering */
  provider?: ProviderOption
  /** User-facing agent choices. Each option maps to an agent/provider pair. */
  agentOptions?: readonly StatusBarAgentOption[]
  /** Callback when an agent/provider pair changes. */
  onAgentProviderChange?: (option: StatusBarAgentOption) => void
  /** Current effort level selection */
  effort?: string | null
  /** Callback when effort level changes */
  onEffortChange?: (next: string) => void
  /** Capability descriptor for effort — when supported=true the effort selector renders */
  effortCapability?: { supported: false } | { supported: true; levels: readonly string[] }
  /** The selected model's default effort, tagged "default" in the effort menu */
  defaultEffort?: string | null
  /** Controlled open state for the effort selector dropdown */
  effortSelectorOpen?: boolean
  /** Callback when the effort selector open state changes */
  onEffortSelectorOpenChange?: (open: boolean) => void
  /** Whether Fast Mode is enabled */
  fastMode?: boolean
  /** Callback when Fast Mode toggle changes */
  onFastModeChange?: (next: boolean) => void
  /** Capability descriptor for Fast Mode — when supported=true the toggle renders */
  fastModeCapability?: { supported: boolean }
}

const STATUS_STYLES: Record<SessionStatus, string> = {
  draft: 'text-muted-foreground',
  running: 'text-[var(--terminal-warning)]',
  ready_for_input: 'text-[var(--terminal-success)]',
  failed: 'text-[var(--terminal-error)]',
  interrupted: 'text-[var(--terminal-warning)]',
}

const STATUS_LABELS: Record<SessionStatus, string> = {
  draft: 'DRAFT',
  running: 'RUNNING',
  ready_for_input: 'READY',
  failed: 'FAILED',
  interrupted: 'INTERRUPTED',
}

export const MODEL_LABELS: Record<string, string> = Object.fromEntries(MODEL_OPTIONS.map((o) => [o.value, o.label]))

export const StatusBar: FC<StatusBarProps> = ({
  status,
  statusText,
  statusClassName,
  model,
  onModelChange,
  modelOptions,
  disabled = false,
  modelSelectorOpen,
  onModelSelectorOpenChange,
  agent,
  onAgentChange,
  provider,
  agentOptions,
  onAgentProviderChange,
  effort,
  onEffortChange,
  effortCapability,
  defaultEffort,
  effortSelectorOpen,
  onEffortSelectorOpenChange,
  fastMode,
  onFastModeChange,
  fastModeCapability,
}) => {
  // Filter models based on agent and provider:
  // - Claude Code only supports Anthropic models
  // - Codelayer supports multiple providers, filter by selected provider
  const filteredModels = modelOptions ?? getModelOptionsForAgentProvider({ agent, provider })
  const availableAgentOptions =
    agentOptions ??
    AGENT_OPTIONS.map((option) => ({
      agent: option.value,
      provider: launcherProviderForAgent(option.value),
      label: option.label,
    }))
  const selectedAgentOption = availableAgentOptions.find(
    (option) => option.agent === agent && option.provider === provider,
  )

  return (
    <div className="flex flex-wrap items-center gap-1">
      {/* Status Badge */}
      <span
        className={cn(
          'font-mono text-xs uppercase tracking-wider',
          statusClassName || STATUS_STYLES[status]
        )}
      >
        {statusText || STATUS_LABELS[status]}
      </span>

      {/* Agent Selector Dropdown */}
      {agent && (onAgentProviderChange || onAgentChange) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={disabled}>
            <AgentPickerTrigger aria-label="Agent" disabled={disabled}>
              <span className="truncate">
                {selectedAgentOption?.label ?? availableAgentOptions.find((option) => option.agent === agent)?.label}
              </span>
            </AgentPickerTrigger>
          </DropdownMenuTrigger>
          <DropdownMenuContent aria-label="Agent" align="start" className="w-48">
            <DropdownMenuLabel className={AGENT_PICKER_MENU_LABEL_CLASS}>Agent</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={`${agent}:${provider ?? ''}`}
              onValueChange={(value) => {
                const option = availableAgentOptions.find((candidate) => `${candidate.agent}:${candidate.provider}` === value)
                if (!option) return
                if (onAgentProviderChange) onAgentProviderChange(option)
                else onAgentChange?.(option.agent)
              }}
            >
              {availableAgentOptions.map((option) => (
                <DropdownMenuRadioItem
                  key={`${option.agent}:${option.provider}`}
                  value={`${option.agent}:${option.provider}`}
                  className={AGENT_PICKER_MENU_ITEM_CLASS}
                >
                  {option.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {/* Model Selector Dropdown - WUI Style */}
      <DropdownMenu open={modelSelectorOpen} onOpenChange={onModelSelectorOpenChange}>
        <DropdownMenuTrigger asChild disabled={disabled}>
          <AgentPickerTrigger aria-label="Model" tooltip="Model" tooltipShortcut="Shift+M" disabled={disabled}>
            <span className="truncate">{modelLabel(model, filteredModels)}</span>
          </AgentPickerTrigger>
        </DropdownMenuTrigger>
        <DropdownMenuContent aria-label="Model" align="start" className="w-56">
          <DropdownMenuLabel className={AGENT_PICKER_MENU_LABEL_CLASS}>Model</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={model} onValueChange={(value) => onModelChange(value as ModelOption)}>
            {filteredModels.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                className={AGENT_PICKER_MENU_ITEM_CLASS}
              >
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Effort Selector — only when capability is supported and handlers are provided */}
      {effortCapability?.supported && onEffortChange && (
        <EffortSelector
          effort={effort}
          onEffortChange={onEffortChange}
          levels={effortCapability.levels}
          defaultEffort={defaultEffort}
          contentAlign="start"
          selectorOpen={effortSelectorOpen}
          onSelectorOpenChange={onEffortSelectorOpenChange}
          disabled={disabled}
        />
      )}

      {/* Fast Mode Toggle — only when capability is supported and handler is provided */}
      {fastModeCapability?.supported && onFastModeChange && (
        <FastModeToggle
          enabled={fastMode ?? false}
          onToggle={onFastModeChange}
          disabled={disabled}
        />
      )}
    </div>
  )
}
