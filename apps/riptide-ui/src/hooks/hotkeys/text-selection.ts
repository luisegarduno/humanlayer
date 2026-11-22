function isTextControl(element: Element | null): element is HTMLInputElement | HTMLTextAreaElement {
	return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
}

function textControlHasSelection(element: HTMLInputElement | HTMLTextAreaElement): boolean {
	try {
		const { selectionStart, selectionEnd } = element
		return selectionStart !== null && selectionEnd !== null && selectionStart !== selectionEnd
	} catch {
		// Inputs such as type="number" throw on selectionStart.
		return false
	}
}

/**
 * True when the user has text selected: a range in the page (the conversation stream,
 * a contenteditable editor) or a range inside the focused input or textarea, which
 * `getSelection()` does not report. Ctrl+C means copy while this holds.
 */
export function documentHasTextSelection(doc: Document = document): boolean {
	const active = doc.activeElement
	if (isTextControl(active) && textControlHasSelection(active)) return true
	const selection = doc.getSelection()
	return !!selection && !selection.isCollapsed && selection.toString().length > 0
}
