import { execFile } from 'node:child_process'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

import * as Effect from 'effect/Effect'

import { Sentry } from '../instrument'
import { DeepLinkPlatformError } from './deep-link.errors'

export interface AppImageIntegrationTarget {
	/** $APPIMAGE: the AppImage file the user launched. */
	readonly appImagePath: string
	/** $APPDIR: where the runtime mounted (or extracted) the image for this launch. */
	readonly appDir: string
	/** $CHROME_DESKTOP: set by Electron from package.json desktopName, e.g. HumanLayerElectronLocal.desktop. */
	readonly desktopName: string
	/** $XDG_DATA_HOME, else ~/.local/share. */
	readonly dataHome: string
}

/** undefined unless running from an AppImage on Linux; the install is then a no-op. */
export function appImageIntegrationTarget(input: {
	readonly platform: NodeJS.Platform
	readonly env: NodeJS.ProcessEnv
	readonly homeDir: string
}): AppImageIntegrationTarget | undefined {
	if (input.platform !== 'linux') return undefined
	const { APPIMAGE, APPDIR, CHROME_DESKTOP, XDG_DATA_HOME } = input.env
	if (!APPIMAGE || !APPDIR || !CHROME_DESKTOP) return undefined
	// The name becomes a file name under applications/; it must not leave that directory.
	if (CHROME_DESKTOP.includes('/')) return undefined
	return {
		appImagePath: APPIMAGE,
		appDir: APPDIR,
		desktopName: CHROME_DESKTOP,
		// XDG Base Directory spec: a relative value is invalid and must be ignored.
		dataHome: XDG_DATA_HOME && isAbsolute(XDG_DATA_HOME) ? XDG_DATA_HOME : join(input.homeDir, '.local', 'share'),
	}
}

// Desktop Entry spec, "Value types": string values escape backslash, newline, CR and tab.
function desktopStringEscape(value: string): string {
	return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t')
}

// Desktop Entry spec, "The Exec key": quote the argument and backslash-escape " ` $ \ inside it.
// String-value escaping then applies to the whole value, so each of those backslashes is doubled
// in the file; GLib rejects the single-level form. A literal % is written %% (not a field code).
function desktopExecPath(path: string): string {
	return desktopStringEscape(`"${path.replace(/["`$\\]/g, '\\$&')}"`).replace(/%/g, '%%')
}

/**
 * Rewrites the entry electron-builder embeds in the AppImage so it launches the AppImage file.
 * Every line is kept except `Exec=AppRun ...`, which becomes `Exec="<path>" <args>` plus a
 * `TryExec=<path>` line. `--no-sandbox` is dropped: AppRun adds it only where user namespaces
 * are unavailable, and the app asks for the Chromium sandbox.
 */
export function appImageDesktopEntry(embeddedEntry: string, appImagePath: string): string {
	let group = ''
	let rewritten = false
	const lines = embeddedEntry.split('\n').flatMap((line) => {
		if (line.startsWith('[')) group = line
		if (group !== '[Desktop Entry]') return [line]
		if (line.startsWith('TryExec=')) return []
		if (!line.startsWith('Exec=AppRun')) return [line]
		rewritten = true
		const [, ...args] = line.slice('Exec='.length).split(' ')
		return [
			['Exec=' + desktopExecPath(appImagePath), ...args.filter((arg) => arg !== '--no-sandbox')].join(' '),
			`TryExec=${desktopStringEscape(appImagePath)}`,
		]
	})
	if (!rewritten) throw new Error('Embedded desktop entry has no Exec=AppRun line')
	return lines.join('\n')
}

/**
 * Refreshes mimeinfo.cache, which the xdg-desktop-portal app chooser (Flatpak browsers) reads.
 * A missing tool is fine: the scheme still registers through mimeapps.list.
 */
export function runUpdateDesktopDatabase(applicationsDir: string, command = 'update-desktop-database'): Promise<void> {
	return new Promise((resolve, reject) => {
		execFile(command, [applicationsDir], { timeout: 10_000 }, (error) => {
			if (error === null || error.code === 'ENOENT') resolve()
			else reject(error)
		})
	})
}

export async function installAppImageDesktopEntry(
	target: AppImageIntegrationTarget,
	updateDesktopDatabase: (applicationsDir: string) => Promise<void> = runUpdateDesktopDatabase,
): Promise<void> {
	const embeddedEntry = await readFile(join(target.appDir, target.desktopName), 'utf8')
	const rendered = appImageDesktopEntry(embeddedEntry, target.appImagePath)
	const applicationsDir = join(target.dataHome, 'applications')
	const entryPath = join(applicationsDir, target.desktopName)
	await mkdir(applicationsDir, { recursive: true })
	// Write then rename, so there is never a half-written entry. A leftover .tmp is overwritten next time.
	await writeFile(`${entryPath}.tmp`, rendered, { mode: 0o644 })
	await rename(`${entryPath}.tmp`, entryPath)
	await updateDesktopDatabase(applicationsDir)
}

/**
 * Runs the install at most once per process. A failed install is logged and reported, then
 * swallowed: losing the entry costs sign-in, not the whole app.
 */
export function makeAppImageDesktopEntryInstaller(
	target: AppImageIntegrationTarget | undefined,
	install: (target: AppImageIntegrationTarget) => Promise<void> = installAppImageDesktopEntry,
): Effect.Effect<Effect.Effect<void>> {
	if (target === undefined) return Effect.succeed(Effect.void)
	return Effect.tryPromise({
		try: () => install(target),
		catch: (cause) => new DeepLinkPlatformError({ operation: 'install_appimage_desktop_entry', cause }),
	}).pipe(
		Effect.tap(() =>
			Effect.logInfo('AppImage desktop entry installed').pipe(
				Effect.annotateLogs({ desktop_name: target.desktopName }),
			),
		),
		Effect.withSpan('deep_link_platform.install_appimage_desktop_entry'),
		Effect.tapError((e) => Effect.logError(e)),
		Effect.tapError((e) => Effect.sync(() => Sentry.captureException(e))),
		Effect.catchTag('DeepLinkPlatformError', () => Effect.void),
		Effect.cached,
	)
}
