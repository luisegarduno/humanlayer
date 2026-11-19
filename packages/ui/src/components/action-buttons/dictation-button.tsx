import { Button } from '@humanlayer/ui/components/button'
import { KeyboardShortcut } from '@humanlayer/ui/components/keyboard-shortcut'
import { Tooltip, TooltipContent, TooltipTrigger } from '@humanlayer/ui/components/tooltip'
import { cn } from '@humanlayer/ui/lib/utils'
import { Loader2, Mic } from 'lucide-react'

export type DictationButtonState = 'idle' | 'starting' | 'recording' | 'transcribing'

export interface DictationButtonProps {
  state: DictationButtonState
  /** Shown in the tooltip, such as `Ctrl+D`. */
  shortcut?: string
  disabled?: boolean
  onClick: () => void
  /** Esc while the button has focus discards the recording. */
  onCancel?: () => void
}

const LABELS: Record<DictationButtonState, string> = {
  idle: 'Dictate',
  starting: 'Starting microphone…',
  recording: 'Stop dictation',
  transcribing: 'Transcribing…',
}

const TOOLTIPS: Record<DictationButtonState, string> = {
  idle: 'Dictate',
  starting: 'Starting microphone…',
  recording: 'Stop and insert the text',
  transcribing: 'Transcribing…',
}

/** The composer's microphone. Speech is transcribed on this device. */
export function DictationButton({ state, shortcut, disabled, onClick, onCancel }: DictationButtonProps) {
  const recording = state === 'recording'
  const busy = state === 'starting' || state === 'transcribing'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={cn(
            'h-7 px-2',
            // Matches BypassButton's enabled state: a red box, with the icon pulsing like the bypass icon on a session.
            recording && [
              'bg-[var(--terminal-error)]/15',
              'text-[var(--terminal-error)]',
              'border-[var(--terminal-error)]/40',
              'hover:bg-[var(--terminal-error)]/25',
              'hover:border-[var(--terminal-error)]',
            ],
          )}
          aria-label={LABELS[state]}
          aria-pressed={recording}
          disabled={disabled || busy}
          onClick={onClick}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && recording && onCancel) {
              event.preventDefault()
              event.stopPropagation()
              onCancel()
            }
          }}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Mic className={cn('h-3.5 w-3.5', recording && 'animate-pulse-error')} />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <span className="flex items-center gap-1.5">
          {TOOLTIPS[state]}
          {shortcut && !busy ? <KeyboardShortcut>{shortcut}</KeyboardShortcut> : null}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}
