import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { KeyboardShortcut } from '@humanlayer/ui/components/keyboard-shortcut'
import { Tooltip, TooltipContent, TooltipTrigger } from '@humanlayer/ui/components/tooltip'
import { cn } from '@humanlayer/ui/lib/utils'

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-none text-sm font-mono font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 hover:[&_kbd]:text-accent outline-none focus-visible:ring-[3px] uppercase tracking-wider border",
  {
    variants: {
      variant: {
        default:
          'bg-accent/20 text-accent border-accent hover:bg-accent hover:text-background focus-visible:border-ring focus-visible:ring-ring/50',
        destructive:
          'bg-background text-destructive border-destructive hover:bg-destructive hover:text-background focus-visible:border-destructive focus-visible:ring-destructive/50',
        outline:
          'bg-transparent text-accent border-accent hover:bg-accent hover:text-background focus-visible:border-ring focus-visible:ring-ring/50',
        secondary:
          'bg-secondary text-secondary-foreground border-border hover:bg-border hover:text-secondary-foreground focus-visible:border-border focus-visible:ring-border/50',
        ghost:
          'bg-transparent text-accent border-transparent hover:bg-accent/10 hover:border-accent focus-visible:border-ring focus-visible:ring-ring/50',
        link: 'text-accent underline-offset-4 hover:underline border-transparent bg-transparent focus-visible:border-ring focus-visible:ring-ring/50',
        'loud-success-cta':
          'bg-transparent text-[var(--terminal-success)] border-[var(--terminal-success)] hover:bg-[var(--terminal-success)]/10 hover:border-[var(--terminal-success)] focus-visible:border-[var(--terminal-success)] focus-visible:ring-[var(--terminal-success)]/50 animate-pulse-success',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[>svg]:px-3',
        sm: 'h-8 gap-1.5 px-3 has-[>svg]:px-2.5',
        xs: 'h-6 gap-1 px-2 text-xs has-[>svg]:px-1.5',
        lg: 'h-10 px-6 has-[>svg]:px-4',
        icon: 'size-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Hover text in the shared tooltip. Use instead of `title`. */
    tooltip?: string
    /** Keycap after the tooltip text, already in the platform's form, e.g. `Shift+M`. */
    tooltipShortcut?: string
  }

function Button({
  className,
  variant,
  size,
  asChild = false,
  type,
  tooltip,
  tooltipShortcut,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button'

  const button = (
    <Comp
      data-slot="button"
      // Native buttons default to type="submit" inside forms, which makes any
      // un-typed Button an implicit submit button. Default to "button" on the
      // native branch only; asChild consumers (links etc.) are untouched.
      type={asChild ? type : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )

  if (!tooltip) return button

  return (
    <ButtonTooltip label={tooltip} shortcut={tooltipShortcut} expanded={props['aria-expanded']}>
      {button}
    </ButtonTooltip>
  )
}

// Menu triggers show their tooltip on hover only. Radix menus return focus to
// their trigger when they close, and a tooltip that opened on that focus would
// pop back up after every selection or Escape.
const preventTooltipOnFocus = (event: React.FocusEvent) => event.preventDefault()

/**
 * The shared tooltip around a `Button`. It sits inside any menu trigger wrapping
 * the button: Slot lets the child's props win, so the `<button>` keeps the
 * menu's `data-state` (the picker's open highlight) and its own `data-slot`.
 */
function ButtonTooltip({
  label,
  shortcut,
  expanded,
  children,
}: {
  label: string
  shortcut: string | undefined
  /** `aria-expanded` from a DropdownMenuTrigger or PopoverTrigger; undefined on plain buttons. */
  expanded: React.AriaAttributes['aria-expanded']
  children: React.ReactElement
}) {
  const [hovered, setHovered] = React.useState(false)
  const opensMenu = expanded !== undefined
  const menuOpen = expanded === true || expanded === 'true'

  // Opening the menu ends the hover. Radix only reports a close when its
  // controlled `open` was true, and the menu has already hidden the tooltip by
  // then, so without this reset the tooltip would return when the menu closes.
  if (menuOpen && hovered) setHovered(false)

  return (
    <Tooltip open={hovered && !menuOpen} onOpenChange={setHovered}>
      <TooltipTrigger asChild onFocus={opensMenu ? preventTooltipOnFocus : undefined}>
        {children}
      </TooltipTrigger>
      <TooltipContent>
        <p className="flex items-center gap-1">
          {label}
          {shortcut ? <KeyboardShortcut>{shortcut}</KeyboardShortcut> : null}
        </p>
      </TooltipContent>
    </Tooltip>
  )
}

export { Button, buttonVariants }
