import { HotkeysProvider } from '@humanlayer/react-hotkeys-hook'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { HOTKEY_SCOPES } from './scopes'
import { useInterruptSessionHotkey } from './useInterruptSessionHotkey'

vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }))

function Harness({ onInterrupt, status = 'running' }: { onInterrupt: () => void; status?: string }) {
	useInterruptSessionHotkey({ sessionStatus: status, enabled: true, onInterrupt })
	return (
		<>
			<p data-testid="reply">The agent replied with a command to run.</p>
			<textarea data-testid="prompt" defaultValue="fix the bug" />
		</>
	)
}

function Wrapper({ children }: { children: ReactNode }) {
	return <HotkeysProvider initiallyActiveScopes={[HOTKEY_SCOPES.SESSION_DETAIL]}>{children}</HotkeysProvider>
}

function pressCtrl(target: Element, key: 'c' | 'x') {
	const init = { key, code: `Key${key.toUpperCase()}`, ctrlKey: true }
	const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
	fireEvent(target, event)
	fireEvent.keyUp(target, init)
	return event
}

function selectContents(element: Element) {
	const range = document.createRange()
	range.selectNodeContents(element)
	document.getSelection()!.removeAllRanges()
	document.getSelection()!.addRange(range)
}

describe('useInterruptSessionHotkey', () => {
	beforeEach(() => {
		vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux x86_64')
	})

	afterEach(() => {
		document.getSelection()?.removeAllRanges()
		cleanup()
		vi.restoreAllMocks()
		fireEvent.blur(window)
	})

	test('Ctrl+C interrupts a running session when nothing is selected', () => {
		const onInterrupt = vi.fn()
		render(<Harness onInterrupt={onInterrupt} />, { wrapper: Wrapper })

		const event = pressCtrl(document.body, 'c')

		expect(onInterrupt).toHaveBeenCalledOnce()
		expect(event.defaultPrevented).toBe(true)
	})

	test('Ctrl+C copies text selected in the conversation stream instead of interrupting', () => {
		const onInterrupt = vi.fn()
		render(<Harness onInterrupt={onInterrupt} />, { wrapper: Wrapper })
		selectContents(screen.getByTestId('reply'))

		const event = pressCtrl(document.body, 'c')

		expect(onInterrupt).not.toHaveBeenCalled()
		expect(event.defaultPrevented).toBe(false)
	})

	test('Ctrl+C on an idle session with a selection shows no warning and keeps the copy', async () => {
		const { toast } = await import('sonner')
		const onInterrupt = vi.fn()
		render(<Harness onInterrupt={onInterrupt} status="completed" />, { wrapper: Wrapper })
		selectContents(screen.getByTestId('reply'))

		const event = pressCtrl(document.body, 'c')

		expect(toast.warning).not.toHaveBeenCalled()
		expect(event.defaultPrevented).toBe(false)
	})

	test('Ctrl+C and Ctrl+X act on text selected in the prompt editor', () => {
		const onInterrupt = vi.fn()
		render(<Harness onInterrupt={onInterrupt} />, { wrapper: Wrapper })
		const prompt = screen.getByTestId('prompt') as HTMLTextAreaElement
		prompt.focus()
		prompt.setSelectionRange(0, 3)

		expect(pressCtrl(prompt, 'c').defaultPrevented).toBe(false)
		expect(pressCtrl(prompt, 'x').defaultPrevented).toBe(false)
		expect(onInterrupt).not.toHaveBeenCalled()
	})
})
