/**
 * Turns spoken symbol names in a transcript into the symbols themselves, so "src slash app" becomes
 * "src/app". The speech models write out what was said, so this runs on their text afterwards.
 */

/**
 * How a symbol sits next to the words around it.
 * - `join`: no space on either side ("src slash app" → "src/app")
 * - `previous`: sticks to the word before ("done comma then" → "done, then")
 * - `next`: sticks to the word after ("open paren x" → "(x")
 * - `pair`: opens, then closes, on alternate uses ("quote hi quote" → "\"hi\"")
 * - `spaced`: keeps the spaces ("a plus b" → "a + b")
 */
export type SymbolSpacing = 'join' | 'previous' | 'next' | 'pair' | 'spaced'

export interface SpokenSymbol {
	/** What the person says, in any case. Several words are fine. */
	phrase: string
	/** What it becomes. Empty keeps the spoken words, which turns a built-in word off. */
	symbol: string
	spacing: SymbolSpacing
}

const rule = (phrases: string, symbol: string, spacing: SymbolSpacing): SpokenSymbol[] =>
	phrases.split('|').map((phrase) => ({ phrase, symbol, spacing }))

export const DEFAULT_SPOKEN_SYMBOLS: ReadonlyArray<SpokenSymbol> = [
	...rule('slash|forward slash', '/', 'join'),
	...rule('backslash|back slash', '\\', 'join'),
	...rule('dash dash|double dash', '--', 'next'),
	...rule('dash|hyphen', '-', 'join'),
	...rule('underscore', '_', 'join'),
	...rule('dot', '.', 'join'),
	...rule('period|full stop', '.', 'previous'),
	...rule('comma', ',', 'previous'),
	...rule('colon', ':', 'previous'),
	...rule('semicolon|semi colon', ';', 'previous'),
	...rule('question mark', '?', 'previous'),
	...rule('exclamation mark|exclamation point', '!', 'previous'),
	...rule('open paren|open parenthesis|left paren', '(', 'next'),
	...rule('close paren|close parenthesis|right paren', ')', 'previous'),
	...rule('open bracket|left bracket', '[', 'next'),
	...rule('close bracket|right bracket', ']', 'previous'),
	...rule('open brace|left brace|open curly brace', '{', 'next'),
	...rule('close brace|right brace|close curly brace', '}', 'previous'),
	...rule('open angle bracket|less than sign', '<', 'spaced'),
	...rule('close angle bracket|greater than sign', '>', 'spaced'),
	...rule('quote|double quote', '"', 'pair'),
	...rule('open quote', '"', 'next'),
	...rule('close quote|end quote', '"', 'previous'),
	...rule('single quote', "'", 'pair'),
	...rule('backtick|back tick', '`', 'pair'),
	...rule('triple backtick|code fence', '```', 'join'),
	...rule('at sign', '@', 'next'),
	...rule('hash sign|hashtag|pound sign', '#', 'next'),
	...rule('dollar sign', '$', 'next'),
	...rule('tilde', '~', 'next'),
	...rule('percent sign', '%', 'previous'),
	...rule('caret', '^', 'join'),
	...rule('ampersand', '&', 'spaced'),
	...rule('asterisk|star sign', '*', 'spaced'),
	...rule('plus sign', '+', 'spaced'),
	...rule('equals sign|equal sign', '=', 'spaced'),
	...rule('pipe|vertical bar', '|', 'spaced'),
	...rule('arrow', '->', 'spaced'),
	...rule('new line|newline', '\n', 'join'),
	...rule('new paragraph', '\n\n', 'join'),
]

/** Text that starts with these sticks to the word before it, like a dictated "comma" or "new line". */
export const ATTACHES_TO_PREVIOUS = /^[\s.,;:!?)\]}%]/

/** Punctuation the model adds around a word on its own, which goes when that word becomes a symbol. */
const MODEL_PUNCTUATION = /^[\s"'“”‘’.,!?;:()]+|[\s"'“”‘’.,!?;:()]+$/g

const TRAILING_PUNCTUATION = /[.,!?;:]+$/

function normalize(word: string): string {
	return word.replace(MODEL_PUNCTUATION, '').toLowerCase()
}

function phraseWords(phrase: string): string[] {
	return phrase
		.split(/[\s-]+/)
		.map(normalize)
		.filter(Boolean)
}

/** The built-in words with the person's own on top: a custom phrase replaces a built-in one. */
export function mergeSpokenSymbols(custom: ReadonlyArray<SpokenSymbol>): SpokenSymbol[] {
	const key = (entry: SpokenSymbol) => phraseWords(entry.phrase).join(' ')
	const overridden = new Set(custom.map(key))
	return [...DEFAULT_SPOKEN_SYMBOLS.filter((entry) => !overridden.has(key(entry))), ...custom].filter(
		(entry) => key(entry) !== '',
	)
}

interface Piece {
	text: string
	/** No space between this piece and the one before. */
	glueBefore: boolean
	/** No space between this piece and the one after. */
	glueAfter: boolean
}

/** Replaces spoken symbol names in `text`. Longer phrases win, so "question mark" beats "mark". */
export function applySpokenSymbols(text: string, symbols: ReadonlyArray<SpokenSymbol>): string {
	const compiled = symbols
		.map((entry) => ({ ...entry, words: phraseWords(entry.phrase) }))
		.filter((entry) => entry.words.length > 0 && entry.symbol !== '')
		.sort((a, b) => b.words.length - a.words.length)
	if (compiled.length === 0) return text

	const tokens = text.split(/\s+/).filter(Boolean)
	const normalized = tokens.map(normalize)
	const pieces: Piece[] = []
	const openPairs = new Set<string>()

	for (let index = 0; index < tokens.length; ) {
		const match = compiled.find((entry) => entry.words.every((word, offset) => normalized[index + offset] === word))
		if (!match) {
			pieces.push({ text: tokens[index] ?? '', glueBefore: false, glueAfter: false })
			index++
			continue
		}
		let spacing = match.spacing
		if (spacing === 'pair') {
			const closing = openPairs.has(match.symbol)
			if (closing) openPairs.delete(match.symbol)
			else openPairs.add(match.symbol)
			spacing = closing ? 'previous' : 'next'
		}
		const glueBefore = spacing === 'join' || spacing === 'previous'
		// "Done, comma." comes back with the model's own comma, so the symbol takes its place.
		const previous = pieces.at(-1)
		if (glueBefore && previous && !previous.glueAfter && match.symbol.trim())
			previous.text = previous.text.replace(TRAILING_PUNCTUATION, '') || previous.text
		pieces.push({
			text: match.symbol,
			glueBefore,
			glueAfter: spacing === 'join' || spacing === 'next',
		})
		index += match.words.length
	}

	let result = ''
	pieces.forEach((piece, index) => {
		const previous = pieces[index - 1]
		if (previous && !previous.glueAfter && !piece.glueBefore) result += ' '
		result += piece.text
	})
	return result
}
