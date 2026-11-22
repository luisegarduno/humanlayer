import type { DictationModel } from '@humanlayer/riptide-electron-rpc'
import { useState } from 'react'

import {
	chooseDictationModel,
	saveSpokenSymbolSettings,
	useDictationModelActions,
	useDictationStatus,
	useSpokenSymbolSettings,
} from '@/hooks/useDictation'
import { SettingRow, SettingsGroup, Toggle } from '@/minimalist/components/SettingsControls'

function formatSize(bytes: number): string {
	return bytes >= 1_000_000_000 ? `${(bytes / 1_000_000_000).toFixed(1)} GB` : `${Math.round(bytes / 1_000_000)} MB`
}

/**
 * Speech models for the composer's microphone, in the desktop app only. Each model downloads
 * once from Hugging Face; after that, speech never leaves this device.
 */
export function DictationSettings() {
	const { supported, models, active } = useDictationStatus()
	const actions = useDictationModelActions()
	const symbols = useSpokenSymbolSettings()
	if (!supported) return null
	return (
		<div id="dictation">
			<SettingsGroup title="Dictation">
				{models.map((model) => (
					<ModelRow
						key={model.id}
						model={model}
						active={active?.id === model.id}
						canSwitch={models.filter((entry) => entry.installed).length > 1}
						actions={actions}
					/>
				))}
				<SettingRow
					label="Spoken symbols"
					description="Say “slash”, “dot”, “comma” or “new line” to type /, ., , or a line break."
				>
					<Toggle
						id="dictation-spoken-symbols"
						label="Spoken symbols"
						checked={symbols.enabled}
						onChange={(enabled) => saveSpokenSymbolSettings({ ...symbols, enabled })}
					/>
				</SettingRow>
			</SettingsGroup>
			<p className="note">
				Press the microphone in the message box to dictate. Speech is transcribed on this device, and the model
				downloads once.
			</p>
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
	const description = download?.error ?? removeError ?? facts.join(' · ')

	return (
		<SettingRow label={model.name} description={description}>
			<div className="srow-actions">
				{downloading ? (
					<>
						<span className="muted" role="status">
							Downloading {percent}%
						</span>
						<button type="button" className="btn" onClick={() => actions.cancel(model.id)}>
							Cancel
						</button>
					</>
				) : model.installed ? (
					<>
						{canSwitch && !active ? (
							<button type="button" className="btn" onClick={() => chooseDictationModel(model.id)}>
								Use
							</button>
						) : null}
						<button
							type="button"
							className="btn ghost"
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
						</button>
					</>
				) : (
					<button type="button" className="btn" onClick={() => void actions.download(model)}>
						{download?.error ? 'Retry download' : `Download ${formatSize(model.sizeBytes)}`}
					</button>
				)}
			</div>
		</SettingRow>
	)
}
