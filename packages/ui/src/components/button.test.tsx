import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'

import { Button } from './button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './dropdown-menu'
import { TooltipProvider } from './tooltip'

function renderWithTooltips(ui: ReactNode) {
  return render(<TooltipProvider delayDuration={0}>{ui}</TooltipProvider>)
}

// Gives any tooltip that would open on a timer, or on the focus Radix returns to
// the trigger after the menu unmounts, time to do so before asserting absence.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)))

function ModelMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label="Model" tooltip="Model" tooltipShortcut="Shift+M">
          Opus
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Sonnet</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

describe('Button tooltip', () => {
  it('renders no title attribute', () => {
    renderWithTooltips(
      <Button aria-label="Model" tooltip="Model" tooltipShortcut="Shift+M">
        Opus
      </Button>,
    )
    expect(screen.getByRole('button', { name: 'Model' }).getAttribute('title')).toBeNull()
  })

  it('shows the label and the shortcut keycap on hover', async () => {
    const user = userEvent.setup()
    renderWithTooltips(
      <Button aria-label="Model" tooltip="Model" tooltipShortcut="Shift+M">
        Opus
      </Button>,
    )

    await user.hover(screen.getByRole('button', { name: 'Model' }))

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Model')
    expect(within(tooltip).getByText('Shift+M').tagName).toBe('KBD')
  })

  it('opens on keyboard focus when the button does not open a menu', async () => {
    const user = userEvent.setup()
    renderWithTooltips(<Button tooltip="Create task">Create</Button>)

    await user.tab()

    expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Create task')
  })

  it('stays hidden on a menu trigger while the menu is open and after Escape returns focus', async () => {
    const user = userEvent.setup()
    renderWithTooltips(<ModelMenu />)
    const trigger = screen.getByRole('button', { name: 'Model' })

    await user.hover(trigger)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Model')

    await user.click(trigger)
    expect(await screen.findByRole('menu')).toBeInTheDocument()
    expect(screen.queryByRole('tooltip')).toBeNull()
    // The menu's state, not the tooltip's, reaches the button for the open highlight.
    expect(trigger).toHaveAttribute('data-state', 'open')

    await user.unhover(trigger)
    await user.hover(trigger)
    await settle()
    expect(screen.queryByRole('tooltip')).toBeNull()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    await waitFor(() => expect(trigger).toHaveFocus())
    await settle()
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('stays hidden on a menu trigger after selecting an item returns focus', async () => {
    const user = userEvent.setup()
    renderWithTooltips(<ModelMenu />)
    const trigger = screen.getByRole('button', { name: 'Model' })

    await user.click(trigger)
    await user.click(await screen.findByRole('menuitem', { name: 'Sonnet' }))

    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    await waitFor(() => expect(trigger).toHaveFocus())
    await settle()
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})
