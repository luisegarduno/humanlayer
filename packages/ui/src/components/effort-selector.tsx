import type { ComponentProps } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from './dropdown-menu'
import {
  AGENT_PICKER_MENU_ITEM_CLASS,
  AGENT_PICKER_MENU_LABEL_CLASS,
  AgentPickerTrigger,
  EffortMeter,
} from './agent-picker'

export interface EffortSelectorProps {
  effort?: string | null
  onEffortChange: (next: string) => void
  levels: readonly string[]
  /** The model's default level, tagged "default" in the menu. */
  defaultEffort?: string | null
  selectorOpen?: boolean
  onSelectorOpenChange?: (open: boolean) => void
  contentSide?: ComponentProps<typeof DropdownMenuContent>['side']
  contentAlign?: ComponentProps<typeof DropdownMenuContent>['align']
  disabled?: boolean
  onBlur?: () => void
  /** Trigger tooltip text. */
  tooltip?: string
  /** Keycap in the trigger tooltip; pass only where the hotkey works. */
  tooltipShortcut?: string
}

/** Reasoning effort picker: signal-bar meter trigger with a chevron, and a menu of levels. */
export function EffortSelector({
  effort,
  onEffortChange,
  levels,
  defaultEffort,
  selectorOpen,
  onSelectorOpenChange,
  contentSide,
  contentAlign = 'end',
  disabled,
  onBlur,
  tooltip = 'Reasoning effort',
  tooltipShortcut,
}: EffortSelectorProps) {
  return (
    <DropdownMenu open={selectorOpen} onOpenChange={onSelectorOpenChange}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <AgentPickerTrigger
          aria-label="Reasoning effort"
          tooltip={tooltip}
          tooltipShortcut={tooltipShortcut}
          disabled={disabled}
          onBlur={onBlur}
        >
          <EffortMeter level={effort} levels={levels} />
          <span className="truncate uppercase">{effort ?? 'Effort'}</span>
        </AgentPickerTrigger>
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label="Reasoning effort" align={contentAlign} side={contentSide} className="w-44">
        <DropdownMenuLabel className={AGENT_PICKER_MENU_LABEL_CLASS}>Reasoning effort</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={effort ?? ''} onValueChange={onEffortChange}>
          {levels.map((level) => (
            <DropdownMenuRadioItem key={level} value={level} className={AGENT_PICKER_MENU_ITEM_CLASS}>
              <span className="flex items-center gap-2">
                <EffortMeter level={level} levels={levels} />
                {level}
              </span>
              {level === defaultEffort && (
                <span className="ml-auto text-[9px] uppercase tracking-wider text-muted-foreground">default</span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
