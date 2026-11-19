import type { WorkspaceState } from '@humanlayer/schemas/effect/workspace'

import type { TaskWorktree } from '@/integrations/desktop/task-worktrees'

export interface WorktreeCleanupSession {
	task_id: string | null
	host_id: string
	working_directory: string
	archived: boolean
}

const trimTrailingSlash = (path: string) => (path.length > 1 ? path.replace(/\/+$/u, '') : path)

const joinPath = (base: string, relative: string) => {
	if (relative.startsWith('/') || relative.startsWith('~')) return relative
	if (relative === '' || relative === '.') return trimTrailingSlash(base)
	return `${trimTrailingSlash(base)}/${relative.replace(/^\.\//u, '')}`
}

const isWithin = (directory: string, root: string) => {
	const normalizedDirectory = trimTrailingSlash(directory)
	const normalizedRoot = trimTrailingSlash(root)
	return normalizedDirectory === normalizedRoot || normalizedDirectory.startsWith(`${normalizedRoot}/`)
}

/**
 * Directories that may sit inside the task's worktrees on this host: the
 * working directory of every task session that ran here, plus each repo of a
 * multi-repo workspace. The host resolves these to linked worktrees and drops
 * anything else, including main checkouts.
 */
export function collectTaskWorktreeDirectories(input: {
	taskId: string
	hostId: string
	sessions: ReadonlyArray<WorktreeCleanupSession>
	workspaceState: WorkspaceState | null | undefined
}): string[] {
	const directories = new Set<string>()
	for (const session of input.sessions) {
		if (session.task_id !== input.taskId || session.host_id !== input.hostId) continue
		if (session.working_directory) directories.add(trimTrailingSlash(session.working_directory))
	}
	const workspaceState = input.workspaceState
	if (directories.size > 0 && workspaceState) {
		for (const repo of workspaceState.repos) {
			directories.add(joinPath(workspaceState.workspaceBaseDirectory, repo.path))
		}
	}
	return [...directories]
}

/**
 * Drop worktrees that another task's unarchived session on this host still
 * works in, so archiving one task never deletes a worktree it shares.
 */
export function excludeWorktreesInUse(input: {
	worktrees: ReadonlyArray<TaskWorktree>
	taskId: string
	hostId: string
	sessions: ReadonlyArray<WorktreeCleanupSession>
}): TaskWorktree[] {
	const directoriesInUse = input.sessions
		.filter((session) => session.task_id !== input.taskId && session.host_id === input.hostId && !session.archived)
		.map((session) => session.working_directory)
	return input.worktrees.filter(
		(worktree) => !directoriesInUse.some((directory) => isWithin(directory, worktree.path)),
	)
}

/** File path from a `git status --porcelain=v1` line (`XY path` or `XY old -> new`). */
export function worktreeChangePath(line: string): string {
	const path = line.slice(3)
	const renameIndex = path.indexOf(' -> ')
	return renameIndex === -1 ? path : path.slice(renameIndex + 4)
}
