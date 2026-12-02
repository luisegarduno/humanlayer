import * as Context from 'effect/Context'
import * as Data from 'effect/Data'
import type * as Effect from 'effect/Effect'

export class ApplicationLaunchFailure extends Data.TaggedError('ApplicationLaunchFailure')<{
	readonly cause: unknown
	readonly message: string
}> {}

/**
 * What opens the path. `MacApplication` is an app bundle name handed to `open -a`; `Executable`
 * is an absolute path to a command-line launcher (such as `/usr/bin/code`) run with the path as
 * its only argument. `null` opens the path with the system's default application.
 */
export type LaunchApplication = Data.TaggedEnum<{
	MacApplication: { readonly name: string }
	Executable: { readonly path: string }
}>
export const LaunchApplication = Data.taggedEnum<LaunchApplication>()

export interface ApplicationLauncherShape {
	readonly openPath: (input: {
		readonly path: string
		readonly application: LaunchApplication | null
	}) => Effect.Effect<void, ApplicationLaunchFailure>
}

export class ApplicationLauncher extends Context.Service<ApplicationLauncher, ApplicationLauncherShape>()(
	'ApplicationLauncher',
) {}
