import { DictationButton } from '@humanlayer/ui/components/action-buttons'
import type { RichTextEditorRef } from '@humanlayer/ui/components/rich-text-editor'
import { type RefObject, useRef } from 'react'
import { toast } from 'sonner'

import { HOTKEY_SCOPES } from '@/hooks/hotkeys/scopes'
import { useAppHotkeys } from '@/hooks/hotkeys/useAppHotkeys'
import { getResponseEditorContentPort } from '@/hooks/use-response-editor-content-port'
import { useDictation } from '@/hooks/useDictation'
import { hotkeysCatalog, toggleDictationShortcut } from '@/hotkeysCatalog'
import { createEditorDraft, type EditorDraft, toEditorContent, withLeadingSpace } from '@/lib/dictation/editor-draft'
import { isElectron } from '@/lib/utils'

/**
 * The microphone for a rich-text message box, with its start/stop hotkey. Shown only in the
 * desktop app once a speech model is installed. Text appears at the editor's caret while the
 * person speaks, and the finished transcript replaces it when they stop.
 */
export function WiredDictationButton(props: { editorRef: RefObject<RichTextEditorRef | null>; disabled?: boolean }) {
	if (!isElectron()) return null
	return <DictationControl {...props} />
}

function DictationControl({
	editorRef,
	disabled,
}: {
	editorRef: RefObject<RichTextEditorRef | null>
	disabled?: boolean
}) {
	const draft = useRef<EditorDraft | null>(null)
	const dictation = useDictation({
		onDraft: (text) => {
			const editor = editorRef.current?.editor
			if (!editor || editor.isDestroyed) return
			if (!draft.current) {
				// The session composer registers a port that knows whether this person may edit a shared prompt.
				const port = getResponseEditorContentPort(editor)
				draft.current = createEditorDraft(editor, () => (port ? port.canInsert() : editor.isEditable))
			}
			draft.current.show(text)
		},
		onText: (text) => {
			const editor = editorRef.current?.editor
			if (!editor || editor.isDestroyed) return
			const start = draft.current?.clear() ?? null
			if (start !== null) editor.commands.setTextSelection(start)
			const content = toEditorContent(withLeadingSpace(editor, editor.state.selection.from, text))
			const port = getResponseEditorContentPort(editor)
			const inserted = port ? port.insert(content) : editor.chain().focus().insertContent(content).run()
			if (!inserted) toast.error('Could not insert the dictated text', { description: text })
		},
		onEnd: () => {
			draft.current?.clear()
			draft.current?.dispose()
			draft.current = null
		},
		onError: (message) => toast.error(message),
	})
	const busy = dictation.phase === 'starting' || dictation.phase === 'transcribing'

	useAppHotkeys(
		hotkeysCatalog.desktopApp.shortcuts.toggleDictation.reactHotkeys,
		(event) => {
			event.preventDefault()
			dictation.toggle()
		},
		{
			scopes: [
				HOTKEY_SCOPES.SESSION_DETAIL,
				HOTKEY_SCOPES.ARTIFACT_PANEL,
				HOTKEY_SCOPES.TASK_NEW,
				HOTKEY_SCOPES.DRAFT_LAUNCHER,
			],
			enabled: dictation.available && !disabled && !busy,
			preventDefault: true,
			enableOnFormTags: true,
			enableOnContentEditable: true,
		},
		[dictation.toggle],
	)

	if (!dictation.available) return null
	return (
		<DictationButton
			state={dictation.phase}
			shortcut={toggleDictationShortcut}
			disabled={disabled}
			onClick={dictation.toggle}
			onCancel={dictation.cancel}
		/>
	)
}
