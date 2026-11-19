import type { Meta, StoryObj } from '@storybook/react'
import { DictationButton, type DictationButtonState } from './dictation-button'

const meta = {
  title: 'UI/ActionButtons/DictationButton',
  component: DictationButton,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof DictationButton>

export default meta
type Story = StoryObj<typeof meta>

const STATES: Array<{ state: DictationButtonState; note: string }> = [
  { state: 'setup', note: 'No speech model downloaded' },
  { state: 'idle', note: 'Ready' },
  { state: 'starting', note: 'Opening the microphone' },
  { state: 'recording', note: 'Recording' },
  { state: 'transcribing', note: 'Transcribing' },
]

export const AllStates: Story = {
  args: { state: 'idle', onClick: () => {} },
  render: () => (
    <div className="flex flex-col gap-4">
      {STATES.map(({ state, note }) => (
        <div key={state} className="flex items-center gap-3">
          <DictationButton state={state} onClick={() => {}} onCancel={() => {}} />
          <span className="text-sm text-muted-foreground">{note}</span>
        </div>
      ))}
    </div>
  ),
}
