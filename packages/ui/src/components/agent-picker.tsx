import type { ComponentProps, KeyboardEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from './button'
import { cn } from '../lib/utils'

/**
 * Shared building blocks for the coding agent, model, and reasoning effort
 * pickers. The task launcher and the session composers both render their
 * pickers with these so the two prompt boxes look and behave the same.
 */

export const AGENT_PICKER_MENU_LABEL_CLASS =
  'font-mono text-[10px] font-normal uppercase tracking-wider text-muted-foreground'
export const AGENT_PICKER_MENU_ITEM_CLASS = 'font-mono text-xs uppercase tracking-wider'

/** Signal-bar meter: one bar per level, filled up to and including `level`. */
export function EffortMeter({ level, levels }: { level: string | null | undefined; levels: readonly string[] }) {
  const filled = level ? levels.indexOf(level) + 1 : 0
  return (
    <span aria-hidden className="flex items-end gap-[2px]" style={{ height: 11 }}>
      {levels.map((_, index) => (
        <span
          key={index}
          className={index < filled ? 'bg-accent' : 'bg-muted-foreground/50'}
          style={{ width: 2, height: 3 + index * 2 }}
        />
      ))}
    </span>
  )
}

// Stop Enter/Space/Arrow keys on a picker trigger from reaching parent hotkey
// handlers (the composer submits on Enter), so keyboard users can open the menu.
const stopTriggerKeyPropagation = (event: KeyboardEvent<HTMLButtonElement>) => {
  if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) event.stopPropagation()
}

export type AgentPickerTriggerProps = Omit<ComponentProps<typeof Button>, 'variant' | 'size'>

/**
 * Text-and-chevron trigger used inside `DropdownMenuTrigger asChild`.
 * Wrap the label in `<span className="truncate">` so long names shrink.
 */
export function AgentPickerTrigger({
  children,
  className,
  onKeyDown,
  ...props
}: AgentPickerTriggerProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onKeyDown={(event) => {
        stopTriggerKeyPropagation(event)
        onKeyDown?.(event)
      }}
      className={cn(
        'h-7 min-w-0 max-w-full gap-1.5 px-2 text-xs text-foreground hover:text-accent data-[state=open]:border-accent data-[state=open]:bg-accent/10 data-[state=open]:text-accent',
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDown aria-hidden className="size-3.5 shrink-0 opacity-50" />
    </Button>
  )
}
