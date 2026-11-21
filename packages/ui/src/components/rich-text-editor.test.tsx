import { act, render } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it } from 'vitest'

import { RichTextEditor, type RichTextEditorRef } from './rich-text-editor'

describe('RichTextEditor placeholder', () => {
  // The session box swaps its placeholder when it gains focus. In an empty box, the swap must
  // leave a plain caret: selecting the empty line drew a highlighted block beside the caret.
  it('keeps a collapsed caret when the placeholder changes in an empty box', async () => {
    const ref = createRef<RichTextEditorRef>()
    const props = { value: null, onChange: () => {} }
    const { rerender, container } = render(<RichTextEditor ref={ref} {...props} placeholder="ENTER to start typing..." />)
    const editor = await waitForEditor(ref)
    act(() => editor.commands.focus())

    rerender(<RichTextEditor ref={ref} {...props} placeholder="Type here" />)

    expect(editor.state.selection.empty).toBe(true)
    expect(editor.state.selection.from).toBe(1)
    expect(container.querySelector('p.is-editor-empty')?.getAttribute('data-placeholder')).toBe('Type here')
  })
})

async function waitForEditor(ref: React.RefObject<RichTextEditorRef | null>) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const editor = ref.current?.editor
    if (editor) return editor
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)))
  }
  throw new Error('editor did not mount')
}
