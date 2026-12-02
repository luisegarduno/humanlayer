import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import { ChildProcess, ChildProcessSpawner } from 'effect/process'

import { ApplicationLauncher, ApplicationLaunchFailure, LaunchApplication } from './application-launcher.service'

/** The command and arguments that open `path`. macOS goes through `open`; Linux uses `xdg-open` for the default app. */
export const launchCommand = (input: {
	readonly platform: NodeJS.Platform
	readonly path: string
	readonly application: LaunchApplication | null
}): { readonly command: string; readonly args: ReadonlyArray<string> } => {
	const { application, path } = input
	if (application === null) {
		return input.platform === 'darwin'
			? { command: '/usr/bin/open', args: [path] }
			: { command: 'xdg-open', args: [path] }
	}
	return LaunchApplication.$match(application, {
		Executable: ({ path: executable }) => ({ command: executable, args: [path] }),
		MacApplication: ({ name }) => ({ command: '/usr/bin/open', args: ['-a', name, path] }),
	})
}

export const makeApplicationLauncherLive = (platform: NodeJS.Platform) =>
	Layer.effect(
		ApplicationLauncher,
		Effect.gen(function* () {
			const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner

			const openPath = Effect.fn('application_launcher.open_path')(function* (input: {
				readonly path: string
				readonly application: LaunchApplication | null
			}) {
				const { command, args } = launchCommand({ platform, ...input })
				const child = ChildProcess.make(command, [...args], {
					detached: true,
					stdin: 'ignore',
					stdout: 'ignore',
					stderr: 'ignore',
				})

				yield* Effect.scoped(
					childProcessSpawner.spawn(child).pipe(
						Effect.flatMap((handle) => handle.unref),
						Effect.asVoid,
					),
				).pipe(Effect.mapError((cause) => new ApplicationLaunchFailure({ cause, message: cause.message })))
			})

			return ApplicationLauncher.of({ openPath })
		}),
	)

export const ApplicationLauncherLive = makeApplicationLauncherLive(process.platform)
