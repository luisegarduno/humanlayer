import { isApplePlatform } from '@/hooks/hotkeys/platform-hotkeys'

type KeyPress = Pick<KeyboardEvent, 'type' | 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>

/**
 * Whether a key press is the toggle-terminal shortcut that xterm would otherwise swallow.
 *
 * Off a Mac the shortcut is Ctrl+J, which xterm handles as a line feed and then stops from
 * bubbling, so the close handler never sees it. On a Mac it is Cmd+J, which xterm already
 * passes through, so Ctrl+J stays a line feed there.
 */
export function isTerminalToggleKey(event: KeyPress, platform?: string): boolean {
	if (isApplePlatform(platform)) return false
	return (
		event.type === 'keydown' &&
		event.ctrlKey &&
		!event.metaKey &&
		!event.altKey &&
		!event.shiftKey &&
		event.key.toLowerCase() === 'j'
	)
}
