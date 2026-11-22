import type { ContextMenuParams } from 'electron'
import { describe, expect, test } from 'vitest'

import { contextMenuTemplate } from '../src/window/context-menu'

const allFlags: ContextMenuParams['editFlags'] = {
	canUndo: true,
	canRedo: true,
	canCut: true,
	canCopy: true,
	canPaste: true,
	canDelete: true,
	canSelectAll: true,
	canEditRichly: true,
}

function roles(items: ReturnType<typeof contextMenuTemplate>) {
	return items.filter((item) => item.type !== 'separator').map((item) => item.role)
}

describe('renderer context menu', () => {
	test('offers Copy for text selected in the conversation stream', () => {
		const items = contextMenuTemplate({
			isEditable: false,
			selectionText: 'The agent replied',
			editFlags: allFlags,
		})
		expect(roles(items)).toEqual(['copy'])
	})

	test('shows no menu when nothing is selected outside an editable field', () => {
		expect(contextMenuTemplate({ isEditable: false, selectionText: '', editFlags: allFlags })).toEqual([])
		expect(contextMenuTemplate({ isEditable: false, selectionText: '  \n', editFlags: allFlags })).toEqual([])
	})

	test('offers the edit actions inside an editable field', () => {
		const items = contextMenuTemplate({ isEditable: true, selectionText: 'draft', editFlags: allFlags })
		expect(roles(items)).toEqual(['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'])
		expect(items.every((item) => item.type === 'separator' || item.enabled)).toBe(true)
	})

	test('disables Cut and Copy in an editable field with no selection', () => {
		const items = contextMenuTemplate({ isEditable: true, selectionText: '', editFlags: allFlags })
		const byRole = Object.fromEntries(items.map((item) => [item.role, item.enabled]))
		expect(byRole.cut).toBe(false)
		expect(byRole.copy).toBe(false)
		expect(byRole.paste).toBe(true)
	})
})
