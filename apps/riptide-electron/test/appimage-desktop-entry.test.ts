import { mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'

import {
	type AppImageIntegrationTarget,
	appImageDesktopEntry,
	appImageIntegrationTarget,
	installAppImageDesktopEntry,
	makeAppImageDesktopEntryInstaller,
	runUpdateDesktopDatabase,
} from '../src/deep-links/appimage-desktop-entry'

// What electron-builder 26.15.3 embeds (LinuxTargetHelper.computeDesktopEntry, AppImage target).
const embeddedEntry = [
	'[Desktop Entry]',
	'Name=HumanLayerElectronLocal',
	'Exec=AppRun --no-sandbox %U',
	'Terminal=false',
	'Type=Application',
	'Icon=HumanLayerElectronLocal',
	'StartupWMClass=HumanLayerElectronLocal',
	'X-AppImage-Version=0.1.12',
	'Comment=Secure Electron host for the Riptide UI',
	'MimeType=x-scheme-handler/humanlayer-electron-local;',
	'Categories=Development;',
	'',
].join('\n')
const appImagePath = '/home/user/Apps/HumanLayerElectronLocal-0.1.12-x86_64.AppImage'
const desktopName = 'HumanLayerElectronLocal.desktop'

describe('appImageDesktopEntry', () => {
	it('points Exec and TryExec at the AppImage, drops --no-sandbox, and keeps every other line', () => {
		expect(appImageDesktopEntry(embeddedEntry, appImagePath)).toBe(
			embeddedEntry.replace('Exec=AppRun --no-sandbox %U', `Exec="${appImagePath}" %U\nTryExec=${appImagePath}`),
		)
	})

	it('escapes the path for the Exec key and the TryExec string', () => {
		const entry = appImageDesktopEntry(embeddedEntry, '/home/u/My "Apps"/$HOME/a\\b/100%/x`y`.AppImage')
		// In the file: Exec="/home/u/My \\"Apps\\"/\\$HOME/a\\\\b/100%%/x\\`y\\`.AppImage" %U
		expect(entry).toContain(
			'\nExec="/home/u/My \\\\"Apps\\\\"/\\\\$HOME/a\\\\\\\\b/100%%/x\\\\`y\\\\`.AppImage" %U\n',
		)
		// In the file: TryExec=/home/u/My "Apps"/$HOME/a\\b/100%/x`y`.AppImage
		expect(entry).toContain('\nTryExec=/home/u/My "Apps"/$HOME/a\\\\b/100%/x`y`.AppImage\n')
	})

	it('keeps arguments other than --no-sandbox', () => {
		const entry = appImageDesktopEntry(
			embeddedEntry.replace('--no-sandbox %U', '--no-sandbox --ozone-platform-hint=auto %U'),
			appImagePath,
		)
		expect(entry).toContain(`\nExec="${appImagePath}" --ozone-platform-hint=auto %U\n`)
	})

	it('rejects an entry without Exec=AppRun', () => {
		expect(() =>
			appImageDesktopEntry(embeddedEntry.replace('Exec=AppRun --no-sandbox %U', 'Exec=/opt/x %U'), appImagePath),
		).toThrow('no Exec=AppRun line')
	})
})

describe('appImageIntegrationTarget', () => {
	const env = {
		APPIMAGE: appImagePath,
		APPDIR: '/tmp/.mount_HumanLabc123',
		CHROME_DESKTOP: desktopName,
	}

	it('describes the AppImage on linux, defaulting the data home to ~/.local/share', () => {
		expect(appImageIntegrationTarget({ platform: 'linux', env, homeDir: '/home/user' })).toEqual({
			appImagePath,
			appDir: '/tmp/.mount_HumanLabc123',
			desktopName,
			dataHome: '/home/user/.local/share',
		})
	})

	it('is undefined off linux', () => {
		expect(appImageIntegrationTarget({ platform: 'darwin', env, homeDir: '/Users/user' })).toBeUndefined()
	})

	it.each(['APPIMAGE', 'APPDIR', 'CHROME_DESKTOP'])('is undefined without %s', (name) => {
		expect(
			appImageIntegrationTarget({ platform: 'linux', env: { ...env, [name]: undefined }, homeDir: '/home/user' }),
		).toBeUndefined()
	})

	it('is undefined when CHROME_DESKTOP is not a plain file name', () => {
		expect(
			appImageIntegrationTarget({
				platform: 'linux',
				env: { ...env, CHROME_DESKTOP: '../evil.desktop' },
				homeDir: '/home/user',
			}),
		).toBeUndefined()
	})

	it('uses an absolute XDG_DATA_HOME and ignores a relative one', () => {
		const target = (XDG_DATA_HOME: string) =>
			appImageIntegrationTarget({ platform: 'linux', env: { ...env, XDG_DATA_HOME }, homeDir: '/home/user' })
		expect(target('/data')?.dataHome).toBe('/data')
		expect(target('data')?.dataHome).toBe('/home/user/.local/share')
	})
})

describe('installAppImageDesktopEntry', () => {
	let root = ''
	let target: AppImageIntegrationTarget
	const installedEntry = () => readFile(join(root, 'data', 'applications', desktopName), 'utf8')
	const noRefresh = () => Promise.resolve()

	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), 'appimage-entry-'))
		const appDir = join(root, 'mount')
		await mkdir(appDir, { recursive: true })
		await writeFile(join(appDir, desktopName), embeddedEntry)
		const iconDir = join(appDir, 'usr', 'share', 'icons', 'hicolor', '512x512', 'apps')
		await mkdir(iconDir, { recursive: true })
		await writeFile(join(iconDir, 'HumanLayerElectronLocal.png'), 'png')
		target = { appImagePath, appDir, desktopName, dataHome: join(root, 'data') }
	})

	afterEach(async () => {
		await rm(root, { recursive: true, force: true })
	})

	it('rebuilds the icon cache after copying the icons', async () => {
		const rebuilt: string[] = []
		await installAppImageDesktopEntry(target, noRefresh, async (hicolorDir) => {
			rebuilt.push(hicolorDir)
		})
		expect(rebuilt).toEqual([join(root, 'data', 'icons', 'hicolor')])
	})

	it('rebuilds an icon cache older than the icons even when the entry is unchanged', async () => {
		await installAppImageDesktopEntry(target, noRefresh, noRefresh)
		const hicolor = join(root, 'data', 'icons', 'hicolor')
		await writeFile(join(hicolor, 'icon-theme.cache'), 'cache')
		await utimes(join(hicolor, 'icon-theme.cache'), 0, 0)

		const rebuilt: string[] = []
		const result = await installAppImageDesktopEntry(target, noRefresh, async (hicolorDir) => {
			rebuilt.push(hicolorDir)
		})
		expect(result).toBe('unchanged')
		expect(rebuilt).toEqual([hicolor])
	})

	it('leaves a current icon cache alone when the entry is unchanged', async () => {
		await installAppImageDesktopEntry(target, noRefresh, noRefresh)
		const hicolor = join(root, 'data', 'icons', 'hicolor')
		await writeFile(join(hicolor, 'icon-theme.cache'), 'cache')

		const rebuilt: string[] = []
		await installAppImageDesktopEntry(target, noRefresh, async (hicolorDir) => {
			rebuilt.push(hicolorDir)
		})
		expect(rebuilt).toEqual([])
	})

	it('writes the rendered entry and leaves no temporary file', async () => {
		expect(await installAppImageDesktopEntry(target, noRefresh, noRefresh)).toBe('written')
		expect(await installedEntry()).toBe(appImageDesktopEntry(embeddedEntry, appImagePath))
		expect(await readdir(join(root, 'data', 'applications'))).toEqual([desktopName])
	})

	it('refreshes the MIME cache for the applications directory after the entry is in place', async () => {
		const refreshed: string[] = []
		await installAppImageDesktopEntry(target, async (applicationsDir) => {
			refreshed.push(applicationsDir)
			expect(await readdir(applicationsDir)).toEqual([desktopName])
		})
		expect(refreshed).toEqual([join(root, 'data', 'applications')])
	})

	it('copies the hicolor icons when it writes the entry', async () => {
		await installAppImageDesktopEntry(target, noRefresh, noRefresh)
		expect(
			await readFile(
				join(root, 'data', 'icons', 'hicolor', '512x512', 'apps', 'HumanLayerElectronLocal.png'),
				'utf8',
			),
		).toBe('png')
	})

	it('writes nothing, refreshes nothing, and copies nothing when the entry is unchanged', async () => {
		await installAppImageDesktopEntry(target, noRefresh, noRefresh)
		const entryPath = join(root, 'data', 'applications', desktopName)
		await utimes(entryPath, 0, 0)
		await rm(join(root, 'data', 'icons'), { recursive: true })
		const refreshed: string[] = []

		const result = await installAppImageDesktopEntry(target, async (applicationsDir) => {
			refreshed.push(applicationsDir)
		})

		expect(result).toBe('unchanged')
		expect((await stat(entryPath)).mtimeMs).toBe(0)
		expect(refreshed).toEqual([])
		expect(await readdir(join(root, 'data'))).toEqual(['applications'])
	})

	it('rewrites the entry after the AppImage moves', async () => {
		await installAppImageDesktopEntry(target, noRefresh, noRefresh)
		expect(
			await installAppImageDesktopEntry(
				{ ...target, appImagePath: '/home/user/Downloads/HL.AppImage' },
				noRefresh,
			),
		).toBe('written')
		expect(await installedEntry()).toContain('\nExec="/home/user/Downloads/HL.AppImage" %U\n')
	})

	it('rewrites the entry after a version change', async () => {
		await installAppImageDesktopEntry(target, noRefresh, noRefresh)
		await writeFile(join(target.appDir, desktopName), embeddedEntry.replace('0.1.12', '0.1.13'))
		expect(await installAppImageDesktopEntry(target, noRefresh, noRefresh)).toBe('written')
		expect(await installedEntry()).toContain('\nX-AppImage-Version=0.1.13\n')
	})

	it('rejects when the MIME refresh fails', async () => {
		await expect(
			installAppImageDesktopEntry(target, () => Promise.reject(new Error('refresh failed'))),
		).rejects.toThrow('refresh failed')
	})

	it('rejects when the AppImage has no embedded entry', async () => {
		await rm(join(target.appDir, desktopName))
		await expect(installAppImageDesktopEntry(target, noRefresh, noRefresh)).rejects.toThrow()
	})
})

describe('runUpdateDesktopDatabase', () => {
	it('resolves when the tool is not installed', async () => {
		await expect(runUpdateDesktopDatabase(tmpdir(), 'humanlayer-missing-update-desktop-database')).resolves.toBe(
			undefined,
		)
	})

	it('rejects when the tool exits non-zero', async () => {
		await expect(runUpdateDesktopDatabase(tmpdir(), 'false')).rejects.toThrow()
	})
})

describe('makeAppImageDesktopEntryInstaller', () => {
	const target: AppImageIntegrationTarget = {
		appImagePath,
		appDir: '/tmp/.mount_HumanLabc123',
		desktopName,
		dataHome: '/home/user/.local/share',
	}

	it.effect('succeeds when the install rejects', () =>
		Effect.gen(function* () {
			const installDesktopEntry = yield* makeAppImageDesktopEntryInstaller(target, () =>
				Promise.reject(new Error('read-only file system')),
			)
			yield* installDesktopEntry
		}),
	)

	it.effect('installs once across repeated registrations', () =>
		Effect.gen(function* () {
			let installs = 0
			const installDesktopEntry = yield* makeAppImageDesktopEntryInstaller(target, async () => {
				installs += 1
				return 'written' as const
			})
			yield* installDesktopEntry
			yield* installDesktopEntry
			expect(installs).toBe(1)
		}),
	)

	it.effect('never installs without a target', () =>
		Effect.gen(function* () {
			let installs = 0
			const installDesktopEntry = yield* makeAppImageDesktopEntryInstaller(undefined, async () => {
				installs += 1
				return 'written' as const
			})
			yield* installDesktopEntry
			expect(installs).toBe(0)
		}),
	)
})
