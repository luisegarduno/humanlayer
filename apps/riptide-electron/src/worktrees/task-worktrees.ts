import { type TaskWorktree, TaskWorktreeError } from '@humanlayer/riptide-electron-rpc'
import * as Effect from 'effect/Effect'
import * as FileSystem from 'effect/FileSystem'
import * as Path from 'effect/Path'

import { collectChildProcessOutput } from '../diagnostics/child-process-output'

const GIT_TIMEOUT_MS = 30_000

const runGit = (directory: string, gitArguments: ReadonlyArray<string>) =>
	collectChildProcessOutput({
		executable: 'git',
		arguments: ['-C', directory, ...gitArguments],
		timeout: GIT_TIMEOUT_MS,
		environment: { GIT_TERMINAL_PROMPT: '0' },
		extendEnvironment: true,
	})

/** Git's own message for a failed command, without the `fatal: ` / `error: ` prefix. */
const gitFailureMessage = (stderr: string, fallback: string): string => {
	const line = stderr
		.split('\n')
		.map((candidate) => candidate.trim())
		.find((candidate) => candidate.length > 0)
	return line ? line.replace(/^(fatal|error):\s*/u, '') : fallback
}

/**
 * Resolve one directory to the linked worktree containing it, or undefined when
 * the directory is missing, outside git, or inside a main checkout.
 */
const toTaskWorktreeError = (path: string) => (cause: unknown) =>
	cause instanceof TaskWorktreeError
		? cause
		: new TaskWorktreeError({ path, message: cause instanceof Error ? cause.message : String(cause) })

const inspectDirectory = (directory: string) =>
	inspectDirectoryUnmapped(directory).pipe(Effect.mapError(toTaskWorktreeError(directory)))

const inspectDirectoryUnmapped = Effect.fn('task_worktrees.inspect_directory')(function* (directory: string) {
	const fileSystem = yield* FileSystem.FileSystem
	const pathService = yield* Path.Path
	const requestedPath = pathService.resolve(directory)
	const exists = yield* fileSystem.exists(requestedPath).pipe(Effect.catch(() => Effect.succeed(false)))
	if (!exists) return undefined

	const revParse = yield* runGit(requestedPath, [
		'rev-parse',
		'--path-format=absolute',
		'--show-toplevel',
		'--git-dir',
		'--git-common-dir',
	])
	if (revParse.exitCode !== 0) return undefined
	const [topLevel, gitDirectory, commonGitDirectory] = revParse.stdout.trim().split('\n')
	if (!topLevel || !gitDirectory || !commonGitDirectory) return undefined

	const [canonicalGitDirectory, canonicalCommonGitDirectory, canonicalTopLevel] = yield* Effect.all([
		fileSystem.realPath(gitDirectory),
		fileSystem.realPath(commonGitDirectory),
		fileSystem.realPath(topLevel),
	])
	// A main checkout's git dir is the common dir. Only linked worktrees differ.
	if (canonicalGitDirectory === canonicalCommonGitDirectory) return undefined

	const [branchOutput, statusOutput] = yield* Effect.all([
		runGit(canonicalTopLevel, ['branch', '--show-current']),
		runGit(canonicalTopLevel, ['status', '--porcelain=v1', '--untracked-files=all']),
	])
	if (statusOutput.exitCode !== 0) {
		return yield* new TaskWorktreeError({
			path: canonicalTopLevel,
			message: gitFailureMessage(statusOutput.stderr, 'git status failed'),
		})
	}
	const branch = branchOutput.exitCode === 0 ? branchOutput.stdout.trim() : ''
	return {
		path: canonicalTopLevel,
		commonGitDirectory: canonicalCommonGitDirectory,
		branch: branch.length > 0 ? branch : undefined,
		changes: statusOutput.stdout.split('\n').filter((line) => line.trim().length > 0),
	} satisfies TaskWorktree
})

export const inspectTaskWorktrees = Effect.fn('task_worktrees.inspect')(function* (input: {
	readonly directories: ReadonlyArray<string>
}) {
	const results = yield* Effect.forEach([...new Set(input.directories)], inspectDirectory, { concurrency: 4 })
	const byPath = new Map<string, TaskWorktree>()
	for (const worktree of results) if (worktree) byPath.set(worktree.path, worktree)
	return [...byPath.values()]
})

export const removeTaskWorktree = Effect.fn('task_worktrees.remove')(function* (input: {
	readonly path: string
	readonly force: boolean
}) {
	// Re-inspect instead of trusting the caller: never remove a main checkout.
	const worktree = yield* inspectDirectory(input.path)
	if (!worktree) {
		return yield* new TaskWorktreeError({ path: input.path, message: 'Not a linked git worktree' })
	}

	const removeArguments = ['worktree', 'remove']
	if (input.force) removeArguments.push('--force')
	removeArguments.push(worktree.path)
	const removal = yield* runGit(worktree.commonGitDirectory, removeArguments).pipe(
		Effect.mapError(toTaskWorktreeError(worktree.path)),
	)
	if (removal.exitCode !== 0) {
		return yield* new TaskWorktreeError({
			path: worktree.path,
			message: gitFailureMessage(removal.stderr, `git worktree remove exited with code ${removal.exitCode}`),
		})
	}
})
