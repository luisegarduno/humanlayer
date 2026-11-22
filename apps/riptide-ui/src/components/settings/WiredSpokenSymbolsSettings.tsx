import { Button } from '@humanlayer/ui/components/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@humanlayer/ui/components/dialog'
import { Input } from '@humanlayer/ui/components/input'
import { Label } from '@humanlayer/ui/components/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@humanlayer/ui/components/select'
import { Switch } from '@humanlayer/ui/components/switch'
import { X } from 'lucide-react'
import { useState } from 'react'

import { saveSpokenSymbolSettings, useSpokenSymbolSettings } from '@/hooks/useDictation'
import { DEFAULT_SPOKEN_SYMBOLS, type SpokenSymbol, type SymbolSpacing } from '@/lib/dictation/spoken-symbols'

const SPACING_LABELS: Record<SymbolSpacing, string> = {
	join: 'No spaces',
	previous: 'Sticks to the word before',
	next: 'Sticks to the word after',
	pair: 'Opens and closes',
	spaced: 'Spaces around',
}

/** Line breaks have no visible symbol, so the list names them. */
export function describeSymbol(symbol: string): string {
	if (symbol === '\n') return 'Line break'
	if (symbol === '\n\n') return 'Blank line'
	return symbol
}

/** The settings row for turning spoken words like "slash" into symbols, with the person's own words. */
export function WiredSpokenSymbolsSettings() {
	const settings = useSpokenSymbolSettings()
	const [editing, setEditing] = useState(false)
	return (
		<div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
			<div className="min-w-0 space-y-1">
				<Label htmlFor="dictation-spoken-symbols" className="text-sm font-medium">
					Spoken symbols
				</Label>
				<p className="text-sm text-muted-foreground">
					Say “slash”, “dot”, “comma” or “new line” to type /, ., , or a line break.
					{settings.custom.length > 0
						? ` ${settings.custom.length} custom ${settings.custom.length === 1 ? 'word' : 'words'}.`
						: ''}
				</p>
			</div>
			<div className="flex items-center gap-2 sm:shrink-0">
				<Button variant="outline" size="sm" onClick={() => setEditing(true)}>
					Edit words
				</Button>
				<Switch
					id="dictation-spoken-symbols"
					checked={settings.enabled}
					onCheckedChange={(enabled) => saveSpokenSymbolSettings({ ...settings, enabled })}
				/>
			</div>
			{editing ? (
				<SpokenSymbolsDialog
					custom={settings.custom}
					onClose={() => setEditing(false)}
					onSave={(custom) => {
						saveSpokenSymbolSettings({ ...settings, custom })
						setEditing(false)
					}}
				/>
			) : null}
		</div>
	)
}

interface DraftRow extends SpokenSymbol {
	key: number
}

function SpokenSymbolsDialog({
	custom,
	onClose,
	onSave,
}: {
	custom: ReadonlyArray<SpokenSymbol>
	onClose: () => void
	onSave: (custom: SpokenSymbol[]) => void
}) {
	const [rows, setRows] = useState<DraftRow[]>(() => custom.map((entry, key) => ({ ...entry, key })))
	const [nextKey, setNextKey] = useState(custom.length)
	const update = (key: number, patch: Partial<SpokenSymbol>) =>
		setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))

	return (
		<Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Spoken symbols</DialogTitle>
					<DialogDescription>
						Add your own words, or reuse a built-in word to change it. Leave the symbol empty to type the
						word as spoken.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-2">
					{rows.length === 0 ? <p className="text-sm text-muted-foreground">No custom words yet.</p> : null}
					{rows.map((row) => (
						<div key={row.key} className="flex items-center gap-2">
							<Input
								aria-label="Spoken word"
								placeholder="Spoken word"
								value={row.phrase}
								onChange={(event) => update(row.key, { phrase: event.target.value })}
								className="flex-1"
							/>
							<Input
								aria-label="Symbol"
								placeholder="Symbol"
								value={row.symbol}
								onChange={(event) => update(row.key, { symbol: event.target.value })}
								className="w-24 font-mono"
							/>
							<Select
								value={row.spacing}
								onValueChange={(spacing) => update(row.key, { spacing: spacing as SymbolSpacing })}
							>
								<SelectTrigger aria-label="Spacing" className="w-[200px]">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{Object.entries(SPACING_LABELS).map(([value, label]) => (
										<SelectItem key={value} value={value}>
											{label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<Button
								variant="ghost"
								size="icon"
								aria-label={`Remove ${row.phrase || 'word'}`}
								onClick={() => setRows((current) => current.filter((entry) => entry.key !== row.key))}
							>
								<X className="size-4" />
							</Button>
						</div>
					))}
					<Button
						variant="outline"
						size="sm"
						onClick={() => {
							setRows((current) => [
								...current,
								{ key: nextKey, phrase: '', symbol: '', spacing: 'spaced' },
							])
							setNextKey(nextKey + 1)
						}}
					>
						Add word
					</Button>
				</div>

				<details className="text-sm">
					<summary className="cursor-pointer text-muted-foreground">Built-in words</summary>
					<div className="mt-2 grid max-h-56 grid-cols-2 gap-x-6 gap-y-1 overflow-y-auto sm:grid-cols-3">
						{DEFAULT_SPOKEN_SYMBOLS.map((entry) => (
							<div key={entry.phrase} className="flex justify-between gap-2">
								<span className="text-muted-foreground">{entry.phrase}</span>
								<span className="font-mono">{describeSymbol(entry.symbol)}</span>
							</div>
						))}
					</div>
				</details>

				<DialogFooter>
					<Button variant="ghost" onClick={onClose}>
						Cancel
					</Button>
					<Button
						onClick={() =>
							onSave(
								rows
									.filter((row) => row.phrase.trim())
									.map(({ phrase, symbol, spacing }) => ({ phrase: phrase.trim(), symbol, spacing })),
							)
						}
					>
						Save
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
