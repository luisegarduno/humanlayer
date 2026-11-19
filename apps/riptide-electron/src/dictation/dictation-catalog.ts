/**
 * Speech models the host can download for dictation. Each is a GGUF file from the
 * handy-computer model catalog on Hugging Face, pinned to a revision and checked by SHA-256.
 */
export interface DictationCatalogEntry {
	readonly id: string
	readonly name: string
	readonly description: string
	readonly languages: ReadonlyArray<string>
	readonly repository: string
	readonly revision: string
	readonly filename: string
	readonly sizeBytes: number
	readonly sha256: string
}

export const DICTATION_CATALOG: ReadonlyArray<DictationCatalogEntry> = [
	{
		id: 'parakeet-unified-en-0.6b',
		name: 'Parakeet English 0.6B',
		description: 'Most accurate for English',
		languages: ['en'],
		repository: 'handy-computer/parakeet-unified-en-0.6b-gguf',
		revision: '7e948f21b7bdbac698d3318db9d350f1096f3b6c',
		filename: 'parakeet-unified-en-0.6b-Q8_0.gguf',
		sizeBytes: 731_357_568,
		sha256: '4b50b6dd862bf6e346929aaf4f5eaacec003bfa3f56462d6c874b41ef2f38795',
	},
	{
		id: 'canary-180m-flash',
		name: 'Canary 180M',
		description: 'Smaller and faster, for English, German, Spanish and French',
		languages: ['en', 'de', 'es', 'fr'],
		repository: 'handy-computer/canary-180m-flash-gguf',
		revision: '46b86384d1db59108d6e060a0fc00924cb58499f',
		filename: 'canary-180m-flash-Q8_0.gguf',
		sizeBytes: 218_447_648,
		sha256: 'f942ab746040b531a29ab78ca3afc8dc9564efd8e4c942b5541e53644be9c408',
	},
]

export function findDictationModel(id: string): DictationCatalogEntry | undefined {
	return DICTATION_CATALOG.find((entry) => entry.id === id)
}

export function dictationModelUrl(entry: DictationCatalogEntry): string {
	return `https://huggingface.co/${entry.repository}/resolve/${entry.revision}/${entry.filename}`
}

/** Platforms with a prebuilt transcribe.cpp package. Electron's Linux builds already need glibc. */
export function isDictationPlatformSupported(platform: string, arch: string): boolean {
	if (platform === 'linux') return arch === 'x64' || arch === 'arm64'
	if (platform === 'darwin') return arch === 'arm64' || arch === 'x64'
	if (platform === 'win32') return arch === 'x64'
	return false
}
