import type { DictationModel } from '@humanlayer/riptide-electron-rpc'

/** The chosen model when it is installed, otherwise the first installed one. */
export function activeDictationModel(
	models: ReadonlyArray<DictationModel>,
	chosen: string | null,
): DictationModel | undefined {
	const installed = models.filter((model) => model.installed)
	return installed.find((model) => model.id === chosen) ?? installed[0]
}
