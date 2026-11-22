import { toast } from 'sonner'

import { HOTKEY_SCOPES } from './scopes'
import { documentHasTextSelection } from './text-selection'
import { useAppHotkeys } from './useAppHotkeys'

const TRANSITIONAL_STATUSES = ['launching', 'interrupt_requested', 'waiting_for_agent', 'resuming']

/**
 * Ctrl+C / Ctrl+X interrupt the session (matching the wui pattern at useSessionActions.ts:247-267)
 * and show a warning toast when the session is not in an interruptable state.
 *
 * Off a Mac, Ctrl+C is also copy and Ctrl+X cut. While text is selected the keystroke belongs to
 * the browser: skip the interrupt and leave the event alone so the copy goes through.
 */
export function useInterruptSessionHotkey({
	sessionStatus,
	enabled,
	onInterrupt,
}: {
	sessionStatus: string | undefined
	enabled: boolean
	onInterrupt: () => void | Promise<void>
}) {
	useAppHotkeys(
		'ctrl+c, ctrl+x',
		(e) => {
			e.preventDefault()
			const isRunning = sessionStatus === 'running'
			const isNeedsApproval = sessionStatus === 'needs_approval'
			const isTransitional = TRANSITIONAL_STATUSES.includes(sessionStatus ?? '')

			if (isRunning || isNeedsApproval) {
				void onInterrupt()
			} else if (isTransitional) {
				toast.warning('Session cannot be interrupted yet', {
					description: 'The session is currently transitioning. Please wait a moment.',
				})
			} else {
				toast.warning('Unable to interrupt session', {
					description: 'Only running sessions can be interrupted.',
				})
			}
		},
		{
			scopes: [HOTKEY_SCOPES.SESSION_DETAIL, HOTKEY_SCOPES.ARTIFACT_PANEL],
			enabled,
			ignoreEventWhen: () => documentHasTextSelection(),
			enableOnFormTags: true,
			enableOnContentEditable: true,
		},
		[enabled, sessionStatus, onInterrupt],
	)
}
