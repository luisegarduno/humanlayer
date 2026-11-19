import { defineConfig } from 'tsup'

const shared = {
	platform: 'node',
	external: ['electron', 'node-pty', 'electron-updater', 'transcribe-cpp'],
	outDir: 'dist',
	sourcemap: true,
	// The two builds run in parallel, so neither cleans; `build:main` empties dist first.
	clean: false,
} as const

export default defineConfig([
	{
		...shared,
		entry: ['src/main.ts', 'src/preload.ts'],
		format: ['cjs'],
		noExternal: ['@humanlayer/riptide-electron-rpc', '@humanlayer/schemas'],
		// Baked in so packaged apps don't read it from the user's shell. Unset means Sentry stays off.
		env: { RIPTIDE_ELECTRON_SENTRY_DSN: process.env.RIPTIDE_ELECTRON_SENTRY_DSN ?? '' },
	},
	{
		...shared,
		// The dictation utility process. ESM, because transcribe-cpp only ships an import entry.
		entry: { 'dictation-worker': 'src/dictation/dictation-worker.ts' },
		format: ['esm'],
		outExtension: () => ({ js: '.mjs' }),
	},
])
