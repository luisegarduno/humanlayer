import type { DictationModel } from '@humanlayer/riptide-electron-rpc'
import { Button } from '@humanlayer/ui/components/button'
import { KeyboardShortcut } from '@humanlayer/ui/components/keyboard-shortcut'
import { Label } from '@humanlayer/ui/components/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@humanlayer/ui/components/select'
import { useState } from 'react'

import { WiredSpokenSymbolsSettings } from '@/components/settings/WiredSpokenSymbolsSettings'
import {
	chooseDictationMicrophone,
	chooseDictationModel,
	useDictationMicrophones,
	useDictationModelActions,
	useDictationStatus,
} from '@/hooks/useDictation'
import { toggleDictationShortcut } from '@/hotkeysCatalog'

function formatSize(bytes: number): string {
	return bytes >= 1_000_000_000 ? `${(bytes / 1_000_000_000).toFixed(1)} GB` : `${Math.round(bytes / 1_000_000)} MB`
}

/**
 * Speech models for the composer's microphone, in the desktop app only. Each model downloads
 * once from Hugging Face; after that, speech never leaves this device.
 */
export function WiredDictationSettings() {
	const { supported, models, active } = useDictationStatus()
	const actions = useDictationModelActions()
	if (!supported) return null
	const installedCount = models.filter((model) => model.installed).length
	return (
		<>
			<div className="space-y-1">
				<Label className="text-sm font-medium">Dictation</Label>
				<p className="text-sm text-muted-foreground">
					Download a speech model to show a microphone in the message box. Press it or{' '}
					<KeyboardShortcut>{toggleDictationShortcut}</KeyboardShortcut> to start and stop. Speech is
					transcribed on this device.
				</p>
			</div>
			{models.map((model) => (
				<ModelRow
					key={model.id}
					model={model}
					active={active?.id === model.id}
					canSwitch={installedCount > 1}
					actions={actions}
				/>
			))}
			{installedCount > 0 ? (
				<>
					<MicrophoneRow />
					<WiredSpokenSymbolsSettings />
				</>
			) : null}
		</>
	)
}

/** Radix Select has no empty value, so the system default gets a stand-in. */
const SYSTEM_DEFAULT = 'system-default'

function MicrophoneRow() {
	const { microphones, chosen } = useDictationMicrophones()
	return (
		<div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
			<div className="min-w-0 space-y-1">
				<Label htmlFor="dictation-microphone" className="text-sm font-medium">
					Microphone
				</Label>
				<p className="text-sm text-muted-foreground">The microphone dictation records from.</p>
			</div>
			<div className="flex items-center sm:shrink-0">
				<Select
					value={chosen ?? SYSTEM_DEFAULT}
					onValueChange={(value) => chooseDictationMicrophone(value === SYSTEM_DEFAULT ? null : value)}
				>
					<SelectTrigger id="dictation-microphone" className="w-[240px]">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={SYSTEM_DEFAULT}>System default</SelectItem>
						{microphones.map((microphone) => (
							<SelectItem key={microphone.deviceId} value={microphone.deviceId}>
								{microphone.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		</div>
	)
}

function ModelRow({
	model,
	active,
	canSwitch,
	actions,
}: {
	model: DictationModel
	active: boolean
	canSwitch: boolean
	actions: ReturnType<typeof useDictationModelActions>
}) {
	const [removing, setRemoving] = useState(false)
	const [removeError, setRemoveError] = useState<string | null>(null)
	const download = actions.progress[model.id]
	const downloading = download && !download.error
	const percent = download ? Math.floor((download.receivedBytes / Math.max(1, download.totalBytes)) * 100) : 0
	const facts = [model.description, formatSize(model.sizeBytes)]
	if (active) facts.push('In use')
	const error = download?.error ?? removeError

	return (
		<div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
			<div className="min-w-0 space-y-1">
				<Label className="text-sm font-medium">{model.name}</Label>
				<p className={error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
					{error ?? facts.join(' · ')}
				</p>
			</div>
			<div className="flex items-center gap-2 sm:shrink-0">
				{downloading ? (
					<>
						<span className="text-xs text-muted-foreground tabular-nums" role="status">
							Downloading {percent}%
						</span>
						<Button variant="outline" size="sm" onClick={() => actions.cancel(model.id)}>
							Cancel
						</Button>
					</>
				) : model.installed ? (
					<>
						{canSwitch && !active ? (
							<Button variant="outline" size="sm" onClick={() => chooseDictationModel(model.id)}>
								Use
							</Button>
						) : null}
						<Button
							variant="ghost"
							size="sm"
							disabled={removing}
							onClick={async () => {
								setRemoving(true)
								setRemoveError(null)
								try {
									await actions.remove(model.id)
								} catch {
									setRemoveError(`Could not delete ${model.name}. Try again.`)
								} finally {
									setRemoving(false)
								}
							}}
						>
							{removing ? 'Deleting…' : 'Delete'}
						</Button>
					</>
				) : (
					<Button variant="outline" size="sm" onClick={() => void actions.download(model)}>
						{download?.error ? 'Retry download' : `Download ${formatSize(model.sizeBytes)}`}
					</Button>
				)}
			</div>
		</div>
	)
}
