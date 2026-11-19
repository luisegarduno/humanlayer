import { execFile } from 'node:child_process'
import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { afterAll, beforeAll, describe, expect, test } from 'vitest'

import { appImageDesktopEntry } from '../src/deep-links/appimage-desktop-entry'

const execFileAsync = promisify(execFile)
// Set by `bun run test:appimage`; the regular test run skips this file.
const appImage = process.env.RIPTIDE_ELECTRON_APPIMAGE ?? ''
const desktopName = 'HumanLayerElectronLocal.desktop'

describe.skipIf(appImage === '')('built AppImage', () => {
	let workDir = ''
	let extracted = ''

	beforeAll(async () => {
		workDir = await mkdtemp(join(tmpdir(), 'appimage-package-'))
		await execFileAsync(appImage, ['--appimage-extract', '*.desktop'], { cwd: workDir })
		await execFileAsync(appImage, ['--appimage-extract', 'usr/share/icons/*'], { cwd: workDir })
		extracted = join(workDir, 'squashfs-root')
	})

	afterAll(async () => {
		if (workDir !== '') await rm(workDir, { recursive: true, force: true })
	})

	// Catches desktopName / linux.executableName drift: the install reads $APPDIR/<CHROME_DESKTOP>.
	test('embeds HumanLayerElectronLocal.desktop', async () => {
		expect(await readdir(extracted)).toContain(desktopName)
	})

	test('the entry has Exec=AppRun and the local scheme', async () => {
		const entry = await readFile(join(extracted, desktopName), 'utf8')
		expect(entry).toMatch(/^Exec=AppRun /m)
		expect(entry).toContain('\nMimeType=x-scheme-handler/humanlayer-electron-local;\n')
		expect(entry).toContain('\nName=HumanLayer\n')
	})

	test('appImageDesktopEntry accepts the embedded entry', async () => {
		const rendered = appImageDesktopEntry(await readFile(join(extracted, desktopName), 'utf8'), appImage)
		expect(rendered).toContain(`\nExec="${appImage}" %U\n`)
		expect(rendered).not.toContain('--no-sandbox')
	})

	test('ships the hicolor icons the install copies', async () => {
		const hicolor = join(extracted, 'usr', 'share', 'icons', 'hicolor')
		const sizes = await readdir(hicolor)
		expect(sizes.length).toBeGreaterThan(0)
		for (const size of sizes) {
			await access(join(hicolor, size, 'apps', 'HumanLayerElectronLocal.png'))
		}
	})
})
