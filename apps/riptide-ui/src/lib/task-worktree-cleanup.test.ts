import { describe, expect, it } from 'vitest'

import {
	collectTaskWorktreeDirectories,
	excludeWorktreesInUse,
	type WorktreeCleanupSession,
	worktreeChangePath,
} from './task-worktree-cleanup'

const session = (overrides: Partial<WorktreeCleanupSession>): WorktreeCleanupSession => ({
	task_id: 'task-1',
	host_id: 'host-a',
	working_directory: '/code/app-wt',
	archived: false,
	...overrides,
})

const worktree = (path: string) => ({ path, commonGitDirectory: '/code/app/.git', branch: 'feature', changes: [] })

describe('collectTaskWorktreeDirectories', () => {
	it('keeps only this task’s sessions on this host, de-duplicated', () => {
		const directories = collectTaskWorktreeDirectories({
			taskId: 'task-1',
			hostId: 'host-a',
			sessions: [
				session({}),
				session({}),
				session({ working_directory: '/code/app' }),
				session({ host_id: 'host-b', working_directory: '/remote/app-wt' }),
				session({ task_id: 'task-2', working_directory: '/code/other-wt' }),
			],
			workspaceState: null,
		})

		expect(directories).toEqual(['/code/app-wt', '/code/app'])
	})

	it('adds multi-repo workspace repos relative to the base directory', () => {
		const directories = collectTaskWorktreeDirectories({
			taskId: 'task-1',
			hostId: 'host-a',
			sessions: [session({ working_directory: '~/wt/eng-1' })],
			workspaceState: {
				workspaceBaseDirectory: '~/wt/eng-1/',
				repos: [
					{ path: 'api', sourceRef: 'main', branch: 'eng-1', primary: true },
					{ path: '.', sourceRef: 'main', branch: 'eng-1', primary: false },
				],
			},
		})

		expect(directories).toEqual(['~/wt/eng-1', '~/wt/eng-1/api'])
	})

	it('ignores the workspace when no session ran on this host', () => {
		const directories = collectTaskWorktreeDirectories({
			taskId: 'task-1',
			hostId: 'host-a',
			sessions: [session({ host_id: 'host-b' })],
			workspaceState: {
				workspaceBaseDirectory: '/wt/eng-1',
				repos: [{ path: 'api', sourceRef: 'main', branch: 'eng-1', primary: true }],
			},
		})

		expect(directories).toEqual([])
	})
})

describe('excludeWorktreesInUse', () => {
	it('drops a worktree another task’s unarchived session works in on this host', () => {
		const result = excludeWorktreesInUse({
			worktrees: [worktree('/code/app-wt'), worktree('/code/app-wt2')],
			taskId: 'task-1',
			hostId: 'host-a',
			sessions: [
				session({ task_id: 'task-2', working_directory: '/code/app-wt/packages/db' }),
				session({ task_id: 'task-3', working_directory: '/code/app-wt2', archived: true }),
				session({ task_id: 'task-4', host_id: 'host-b', working_directory: '/code/app-wt2' }),
				session({ working_directory: '/code/app-wt2' }),
			],
		})

		expect(result.map((entry) => entry.path)).toEqual(['/code/app-wt2'])
	})

	it('does not treat a sibling with a shared prefix as inside the worktree', () => {
		const result = excludeWorktreesInUse({
			worktrees: [worktree('/code/app-wt')],
			taskId: 'task-1',
			hostId: 'host-a',
			sessions: [session({ task_id: 'task-2', working_directory: '/code/app-wt-2' })],
		})

		expect(result).toHaveLength(1)
	})
})

describe('worktreeChangePath', () => {
	it('reads modified, untracked, and renamed entries', () => {
		expect(worktreeChangePath(' M src/index.ts')).toBe('src/index.ts')
		expect(worktreeChangePath('?? notes.txt')).toBe('notes.txt')
		expect(worktreeChangePath('R  old.ts -> new.ts')).toBe('new.ts')
	})
})
