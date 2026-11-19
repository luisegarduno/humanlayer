import { DictationButton, type DictationButtonState } from '@humanlayer/ui/components/action-buttons'
import type { RichTextEditorRef } from '@humanlayer/ui/components/rich-text-editor'
import { useNavigate } from '@tanstack/react-router'
import type { Editor } from '@tiptap/react'
import type { RefObject } from 'react'
import { toast } from 'sonner'

import { getResponseEditorContentPort } from '@/hooks/use-response-editor-content-port'
import { useDictation } from '@/hooks/useDictation'
import { isElectron } from '@/lib/utils'

/** Adds a space before the text when the caret sits right after a word. */
function withLeadingSpace(editor: Editor, text: string): string {
	const { from } = editor.state.selection
	const before = from > 1 ? editor.state.doc.textBetween(from - 1, from, '\n', '\n') : ''
	return before && !/\s/.test(before) ? ` ${text}` : text
}

/**
 * The microphone for a rich-text message box. Desktop app only: elsewhere it renders nothing.
 * The transcript lands at the caret of the editor behind `editorRef`.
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
	const navigate = useNavigate()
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
	if (!dictation.available && !dictation.needsModel) return null

	const state: DictationButtonState = dictation.needsModel
		? 'setup'
		: dictation.phase === 'idle'
			? 'idle'
			: dictation.phase
	return (
		<DictationButton
			state={state}
			disabled={disabled}
			onClick={() =>
				dictation.needsModel
					? void navigate({ to: '/settings/general', hash: 'dictation' })
					: dictation.toggle()
			}
			onCancel={dictation.cancel}
		/>
	)
}
