// The Insert key switches a text box into overtype mode in both desktop engines:
// Chromium (Electron) and WebKitGTK (the Linux Tauri app) map a bare Insert to
// their overwrite editing command. The caret then draws as a solid block over the
// next character, and typing replaces text instead of inserting it. The mode
// belongs to the page, not the field, so clicking elsewhere does not clear it, and
// Insert sits next to Delete on many laptop keyboards, so it is easy to hit by
// accident. Nothing in the app uses overtype, so cancel the key in editable fields
// and keep the normal blinking bar caret.
//
// Only a bare Insert is cancelled: Shift+Insert pastes and Ctrl+Insert copies on
// Linux and Windows. The terminal handles its own keys, so it is left alone.

let guardInstalled = false

function isEditable(target: EventTarget | null): target is HTMLElement {
	if (!(target instanceof HTMLElement)) return false
	if (target.closest('.xterm')) return false
	return target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement
}

function blockOvertypeToggle(event: KeyboardEvent): void {
	if (event.key !== 'Insert' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return
	if (!isEditable(event.target)) return
	event.preventDefault()
}

export function installOvertypeGuard(): void {
	if (guardInstalled) return
	guardInstalled = true
	window.addEventListener('keydown', blockOvertypeToggle)
}

export function uninstallOvertypeGuard(): void {
	if (!guardInstalled) return
	guardInstalled = false
	window.removeEventListener('keydown', blockOvertypeToggle)
}
