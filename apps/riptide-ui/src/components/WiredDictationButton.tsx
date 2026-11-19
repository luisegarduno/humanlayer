import { DictationButton } from '@humanlayer/ui/components/action-buttons'
import type { RichTextEditorRef } from '@humanlayer/ui/components/rich-text-editor'
import type { Editor } from '@tiptap/react'
import type { RefObject } from 'react'
import { toast } from 'sonner'

import { HOTKEY_SCOPES } from '@/hooks/hotkeys/scopes'
import { useAppHotkeys } from '@/hooks/hotkeys/useAppHotkeys'
import { getResponseEditorContentPort } from '@/hooks/use-response-editor-content-port'
import { useDictation } from '@/hooks/useDictation'
import { hotkeysCatalog, toggleDictationShortcut } from '@/hotkeysCatalog'
import { isElectron } from '@/lib/utils'

/** Adds a space before the text when the caret sits right after a word. */
function withLeadingSpace(editor: Editor, text: string): string {
	const { from } = editor.state.selection
	const before = from > 1 ? editor.state.doc.textBetween(from - 1, from, '\n', '\n') : ''
	return before && !/\s/.test(before) ? ` ${text}` : text
}

/**
 * The microphone for a rich-text message box, with its start/stop hotkey. Shown only in the
 * desktop app once a speech model is installed. The transcript lands at the editor's caret.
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
	const dictation = useDictation({
		onText: (text) => {
			const editor = editorRef.current?.editor
			if (!editor || editor.isDestroyed) return
			const content = withLeadingSpace(editor, text)
			// The session composer registers a port that knows whether this person may edit a shared prompt.
			const port = getResponseEditorContentPort(editor)
			const inserted = port ? port.insert(content) : editor.chain().focus().insertContent(content).run()
			if (!inserted) toast.error('Could not insert the dictated text', { description: text })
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
			scopes: [HOTKEY_SCOPES.SESSION_DETAIL, HOTKEY_SCOPES.ARTIFACT_PANEL, HOTKEY_SCOPES.TASK_NEW],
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
