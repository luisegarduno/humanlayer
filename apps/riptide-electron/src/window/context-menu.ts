import type { ContextMenuParams, MenuItemConstructorOptions } from 'electron'

type ContextMenuInput = Pick<ContextMenuParams, 'isEditable' | 'selectionText' | 'editFlags'>

/**
 * Electron shows no context menu by default, so right-clicking selected text in the
 * renderer offered nothing. Build the edit menu a browser would show: Copy for a
 * selection, plus Cut/Paste/Select all inside an editable field. Returns an empty
 * list when there is nothing to offer, so the caller shows no menu.
 */
export function contextMenuTemplate({
	isEditable,
	selectionText,
	editFlags,
}: ContextMenuInput): MenuItemConstructorOptions[] {
	const hasSelection = selectionText.trim().length > 0
	if (isEditable) {
		return [
			{ role: 'undo', enabled: editFlags.canUndo },
			{ role: 'redo', enabled: editFlags.canRedo },
			{ type: 'separator' },
			{ role: 'cut', enabled: editFlags.canCut && hasSelection },
			{ role: 'copy', enabled: editFlags.canCopy && hasSelection },
			{ role: 'paste', enabled: editFlags.canPaste },
			{ type: 'separator' },
			{ role: 'selectAll', enabled: editFlags.canSelectAll },
		]
	}
	if (hasSelection) return [{ role: 'copy' }]
	return []
}
