import { Button } from '@humanlayer/ui/components/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@humanlayer/ui/components/tooltip'
import { cn } from '@humanlayer/ui/lib/utils'
import { Loader2, Mic, Square } from 'lucide-react'

export type DictationButtonState = 'setup' | 'idle' | 'starting' | 'recording' | 'transcribing'

export interface DictationButtonProps {
  state: DictationButtonState
  disabled?: boolean
  onClick: () => void
  /** Esc while the button has focus discards the recording. */
  onCancel?: () => void
}

const LABELS: Record<DictationButtonState, string> = {
  setup: 'Set up dictation',
  idle: 'Dictate',
  starting: 'Starting microphone…',
  recording: 'Stop dictation',
  transcribing: 'Transcribing…',
}

const TOOLTIPS: Record<DictationButtonState, string> = {
  setup: 'Download a speech model in settings to dictate',
  idle: 'Dictate',
  starting: 'Starting microphone…',
  recording: 'Stop and insert the text. Esc discards it.',
  transcribing: 'Transcribing…',
}

/** The composer's microphone. Speech is transcribed on this device. */
export function DictationButton({ state, disabled, onClick, onCancel }: DictationButtonProps) {
  const recording = state === 'recording'
  const busy = state === 'starting' || state === 'transcribing'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={cn('h-7 px-2', recording && 'text-destructive hover:text-destructive')}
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
          ) : recording ? (
            <Square className="h-3 w-3 animate-pulse" fill="currentColor" />
          ) : (
            <Mic className="h-3.5 w-3.5" />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <p>{TOOLTIPS[state]}</p>
      </TooltipContent>
    </Tooltip>
  )
}
