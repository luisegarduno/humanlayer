import {
	EditorAccessError,
	EditorLaunchError,
	EditorNotInstalledError,
	PathNotFoundError,
	type Editor,
} from '@humanlayer/riptide-electron-rpc'
import * as Effect from 'effect/Effect'
import * as FileSystem from 'effect/FileSystem'
import * as Layer from 'effect/Layer'
import * as Match from 'effect/Match'
import * as Path from 'effect/Path'

import { Sentry } from '../instrument'
import { ElectronPlatform } from '../platform/electron-platform.service'
import { ApplicationLauncher, LaunchApplication } from './application-launcher.service'
import { EditorService } from './editor-service'

const editorApplications: Record<Editor, { readonly name: string; readonly website: string }> = {
	cursor: { name: 'Cursor', website: 'cursor.sh' },
	code: { name: 'Visual Studio Code', website: 'code.visualstudio.com' },
	zed: { name: 'Zed', website: 'zed.dev' },
}

/**
 * Linux has no app-bundle lookup, so each editor is found by its command-line launcher.
 * VS Code's .deb (from code.visualstudio.com) installs `/usr/bin/code`, a link to
 * `/usr/share/code/bin/code`. Other install methods and editors are not handled yet.
 */
const linuxEditorExecutables: Record<Editor, ReadonlyArray<string>> = {
	cursor: [],
	code: ['/usr/bin/code', '/usr/share/code/bin/code'],
	zed: [],
}

const imageExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico', '.tiff', '.tif'])

export const makeEditorServiceLive = (osPlatform: NodeJS.Platform) =>
	Layer.effect(
		EditorService,
		Effect.gen(function* () {
			const applicationLauncher = yield* ApplicationLauncher
			const fileSystem = yield* FileSystem.FileSystem
			const pathService = yield* Path.Path
			const platform = yield* ElectronPlatform

			const expandTilde = (inputPath: string): string => {
				if (inputPath === '~') return platform.homeDirectory
				return inputPath.startsWith('~/')
					? pathService.join(platform.homeDirectory, inputPath.slice(2))
					: inputPath
			}

			const ensurePathExists = (inputPath: string) =>
				fileSystem.access(inputPath).pipe(
					Effect.catchTag('PlatformError', (error) =>
						Match.value(error.reason).pipe(
							Match.when({ _tag: 'NotFound' }, () =>
								Effect.fail(
									new PathNotFoundError({
										path: inputPath,
										message: `Directory does not exist: ${inputPath}`,
									}),
								),
							),
							Match.orElse(() =>
								Effect.logError(error).pipe(
									Effect.andThen(Effect.sync(() => Sentry.captureException(error))),
									Effect.andThen(
										Effect.fail(new EditorAccessError({ path: inputPath, message: error.message })),
									),
								),
							),
						),
					),
				)

			/** Where the editor could be installed, and how to launch it from each spot. */
			const editorCandidates = (
				editor: Editor,
			): ReadonlyArray<{ location: string; launch: LaunchApplication }> => {
				if (osPlatform === 'linux') {
					return linuxEditorExecutables[editor].map((location) => ({
						location,
						launch: LaunchApplication.Executable({ path: location }),
					}))
				}
				const { name } = editorApplications[editor]
				const launch = LaunchApplication.MacApplication({ name })
				return [
					pathService.join('/Applications', `${name}.app`),
					pathService.join(platform.homeDirectory, 'Applications', `${name}.app`),
					pathService.join('/System/Applications', `${name}.app`),
				].map((location) => ({ location, launch }))
			}

			const resolveEditor = (editor: Editor) => {
				const application = editorApplications[editor]
				const candidates = editorCandidates(editor)

				const checkCandidate = (
					index: number,
				): Effect.Effect<LaunchApplication, EditorNotInstalledError | EditorAccessError> => {
					const candidate = candidates[index]
					if (candidate === undefined) {
						return Effect.fail(
							new EditorNotInstalledError({
								editor,
								message: `${application.name} is not installed. Please install it from https://${application.website}`,
							}),
						)
					}

					return fileSystem.access(candidate.location).pipe(
						Effect.as(candidate.launch),
						Effect.catchTag('PlatformError', (error) =>
							Match.value(error.reason).pipe(
								Match.when({ _tag: 'NotFound' }, () => checkCandidate(index + 1)),
								Match.orElse(() =>
									Effect.logError(error).pipe(
										Effect.andThen(Effect.sync(() => Sentry.captureException(error))),
										Effect.andThen(
											Effect.fail(
												new EditorAccessError({
													path: candidate.location,
													message: error.message,
												}),
											),
										),
									),
								),
							),
						),
					)
				}

				return checkCandidate(0)
			}

			const open = Effect.fn('editor.open')(function* (input: {
				readonly path: string
				readonly editor: Editor | null
			}) {
				const expandedPath = expandTilde(input.path)
				const isImage = imageExtensions.has(pathService.extname(expandedPath).toLowerCase())
				const selectedEditor = isImage ? null : input.editor

				yield* ensurePathExists(expandedPath)
				const application = selectedEditor === null ? null : yield* resolveEditor(selectedEditor)
				yield* applicationLauncher.openPath({ path: expandedPath, application }).pipe(
					Effect.tapError((e) => Effect.logError(e)),
					Effect.tapError((e) => Effect.sync(() => Sentry.captureException(e))),
					Effect.mapError(
						(error) =>
							new EditorLaunchError({
								message: error.message,
							}),
					),
				)
			})

			return EditorService.of({ open })
		}),
	)

export const EditorServiceLive = makeEditorServiceLive(process.platform)
