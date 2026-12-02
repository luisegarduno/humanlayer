import * as NodePath from '@effect/platform-node/NodePath'
import { describe, expect, it } from '@effect/vitest'
import { EditorAccessError, EditorNotInstalledError } from '@humanlayer/riptide-electron-rpc'
import * as Effect from 'effect/Effect'
import * as FileSystem from 'effect/FileSystem'
import * as Layer from 'effect/Layer'
import * as PlatformError from 'effect/PlatformError'
import * as Stream from 'effect/Stream'

import { launchCommand } from '../src/editor/application-launcher.layer'
import { ApplicationLauncher, LaunchApplication } from '../src/editor/application-launcher.service'
import { EditorService } from '../src/editor/editor-service'
import { makeEditorServiceLive } from '../src/editor/editor-service.layer'
import { ElectronPlatform } from '../src/platform/electron-platform.service'

const missingPath = (path: string) =>
	PlatformError.systemError({
		_tag: 'NotFound',
		module: 'FileSystem',
		method: 'access',
		pathOrDescriptor: path,
	})

const electronPlatform = Layer.succeed(
	ElectronPlatform,
	ElectronPlatform.of({
		productName: 'HumanLayerElectronDev',
		version: '0.1.0',
		isPackaged: false,
		resourcesPath: '/resources',
		preloadPath: '/app/preload.cjs',
		homeDirectory: '/Users/test',
		userDataPath: '/test/profile',
		configureBeforeReady: () => Effect.void,
		whenReady: Effect.void,
		requestSingleInstanceLock: Effect.succeed(true),
		secondInstanceEvents: Stream.empty,
		quit: Effect.void,
		resolveWindowState: ({ persistedState, defaultWidth, defaultHeight }) =>
			Effect.succeed(
				persistedState ?? { width: defaultWidth, height: defaultHeight, x: 0, y: 0, maximized: false },
			),
		setApplicationIcon: () => Effect.void,
		openWindow: () => Effect.die('openWindow was not expected'),
	}),
)

describe('EditorService', () => {
	it.effect('opens a file with an installed editor through the launcher service', () => {
		const launches: Array<{ readonly path: string; readonly application: LaunchApplication | null }> = []
		const fileSystem = FileSystem.layerNoop({
			access: (path) =>
				path === '/work/file.ts' || path === '/Applications/Cursor.app'
					? Effect.void
					: Effect.fail(missingPath(path)),
		})
		const launcher = Layer.succeed(
			ApplicationLauncher,
			ApplicationLauncher.of({
				openPath: (input) =>
					Effect.sync(() => {
						launches.push(input)
					}),
			}),
		)
		const layer = makeEditorServiceLive('darwin').pipe(
			Layer.provide(Layer.mergeAll(fileSystem, NodePath.layer, electronPlatform, launcher)),
		)

		return Effect.gen(function* () {
			const editorService = yield* EditorService
			yield* editorService.open({ path: '/work/file.ts', editor: 'cursor' })

			expect(launches).toEqual([
				{ path: '/work/file.ts', application: LaunchApplication.MacApplication({ name: 'Cursor' }) },
			])
		}).pipe(Effect.provide(layer))
	})

	it.effect('expands home paths and opens images with the system application', () => {
		const launches: Array<{ readonly path: string; readonly application: LaunchApplication | null }> = []
		const fileSystem = FileSystem.layerNoop({ access: () => Effect.void })
		const launcher = Layer.succeed(
			ApplicationLauncher,
			ApplicationLauncher.of({
				openPath: (input) =>
					Effect.sync(() => {
						launches.push(input)
					}),
			}),
		)
		const layer = makeEditorServiceLive('darwin').pipe(
			Layer.provide(Layer.mergeAll(fileSystem, NodePath.layer, electronPlatform, launcher)),
		)

		return Effect.gen(function* () {
			const editorService = yield* EditorService
			yield* editorService.open({ path: '~/screenshots/image.png', editor: 'zed' })

			expect(launches).toEqual([{ path: '/Users/test/screenshots/image.png', application: null }])
		}).pipe(Effect.provide(layer))
	})

	it.effect('preserves unexpected filesystem failures as typed access errors', () => {
		const permissionFailure = PlatformError.systemError({
			_tag: 'PermissionDenied',
			module: 'FileSystem',
			method: 'access',
			pathOrDescriptor: '/work/private.ts',
			description: 'denied by test filesystem',
		})
		const fileSystem = FileSystem.layerNoop({ access: () => Effect.fail(permissionFailure) })
		const launcher = Layer.succeed(
			ApplicationLauncher,
			ApplicationLauncher.of({ openPath: () => Effect.die('launcher was not expected') }),
		)
		const layer = makeEditorServiceLive('darwin').pipe(
			Layer.provide(Layer.mergeAll(fileSystem, NodePath.layer, electronPlatform, launcher)),
		)

		return Effect.gen(function* () {
			const editorService = yield* EditorService
			const error = yield* Effect.flip(editorService.open({ path: '/work/private.ts', editor: null }))

			expect(error).toStrictEqual(
				new EditorAccessError({ path: '/work/private.ts', message: permissionFailure.message }),
			)
		}).pipe(Effect.provide(layer))
	})

	const recordingLauncher = () => {
		const launches: Array<{ readonly path: string; readonly application: LaunchApplication | null }> = []
		const layer = Layer.succeed(
			ApplicationLauncher,
			ApplicationLauncher.of({
				openPath: (input) =>
					Effect.sync(() => {
						launches.push(input)
					}),
			}),
		)
		return { launches, layer }
	}

	it.effect('opens VS Code on Linux through the launcher the .deb installs', () => {
		const launcher = recordingLauncher()
		const fileSystem = FileSystem.layerNoop({
			access: (path) =>
				path === '/home/test/project' || path === '/usr/bin/code'
					? Effect.void
					: Effect.fail(missingPath(path)),
		})
		const layer = makeEditorServiceLive('linux').pipe(
			Layer.provide(Layer.mergeAll(fileSystem, NodePath.layer, electronPlatform, launcher.layer)),
		)

		return Effect.gen(function* () {
			const editorService = yield* EditorService
			yield* editorService.open({ path: '/home/test/project', editor: 'code' })

			expect(launcher.launches).toEqual([
				{ path: '/home/test/project', application: LaunchApplication.Executable({ path: '/usr/bin/code' }) },
			])
		}).pipe(Effect.provide(layer))
	})

	it.effect('falls back to the .deb install directory when /usr/bin/code is missing', () => {
		const launcher = recordingLauncher()
		const fileSystem = FileSystem.layerNoop({
			access: (path) =>
				path === '/home/test/project' || path === '/usr/share/code/bin/code'
					? Effect.void
					: Effect.fail(missingPath(path)),
		})
		const layer = makeEditorServiceLive('linux').pipe(
			Layer.provide(Layer.mergeAll(fileSystem, NodePath.layer, electronPlatform, launcher.layer)),
		)

		return Effect.gen(function* () {
			const editorService = yield* EditorService
			yield* editorService.open({ path: '/home/test/project', editor: 'code' })

			expect(launcher.launches).toEqual([
				{
					path: '/home/test/project',
					application: LaunchApplication.Executable({ path: '/usr/share/code/bin/code' }),
				},
			])
		}).pipe(Effect.provide(layer))
	})

	it.effect('reports VS Code as not installed on Linux when no launcher exists', () => {
		const launcher = recordingLauncher()
		const fileSystem = FileSystem.layerNoop({
			access: (path) => (path === '/home/test/project' ? Effect.void : Effect.fail(missingPath(path))),
		})
		const layer = makeEditorServiceLive('linux').pipe(
			Layer.provide(Layer.mergeAll(fileSystem, NodePath.layer, electronPlatform, launcher.layer)),
		)

		return Effect.gen(function* () {
			const editorService = yield* EditorService
			const error = yield* Effect.flip(editorService.open({ path: '/home/test/project', editor: 'code' }))

			expect(error).toBeInstanceOf(EditorNotInstalledError)
			expect(launcher.launches).toEqual([])
		}).pipe(Effect.provide(layer))
	})
})

describe('launchCommand', () => {
	it('runs an executable launcher with the path as its argument', () => {
		expect(
			launchCommand({
				platform: 'linux',
				path: '/home/test/project',
				application: LaunchApplication.Executable({ path: '/usr/bin/code' }),
			}),
		).toEqual({ command: '/usr/bin/code', args: ['/home/test/project'] })
	})

	it('opens the default application with xdg-open on Linux and open on macOS', () => {
		expect(launchCommand({ platform: 'linux', path: '/tmp/a.png', application: null })).toEqual({
			command: 'xdg-open',
			args: ['/tmp/a.png'],
		})
		expect(launchCommand({ platform: 'darwin', path: '/tmp/a.png', application: null })).toEqual({
			command: '/usr/bin/open',
			args: ['/tmp/a.png'],
		})
	})

	it('opens a macOS app bundle by name', () => {
		expect(
			launchCommand({
				platform: 'darwin',
				path: '/work',
				application: LaunchApplication.MacApplication({ name: 'Cursor' }),
			}),
		).toEqual({ command: '/usr/bin/open', args: ['-a', 'Cursor', '/work'] })
	})
})
