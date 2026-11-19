import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import * as NodeServices from '@effect/platform-node/NodeServices'
import { afterEach, describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'

import { inspectTaskWorktrees, removeTaskWorktree } from '../src/worktrees/task-worktrees'

const temporaryDirectories: string[] = []

const git = (cwd: string, ...args: string[]) =>
	execFileSync('git', args, {
		cwd,
		stdio: 'pipe',
		env: {
			...process.env,
			GIT_AUTHOR_NAME: 'Test',
			GIT_AUTHOR_EMAIL: 'test@example.com',
			GIT_COMMITTER_NAME: 'Test',
			GIT_COMMITTER_EMAIL: 'test@example.com',
		},
	}).toString()

/** A main checkout with one commit plus a linked worktree on branch `feature`. */
const createRepositoryWithWorktree = () => {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'riptide-electron-worktrees-')))
	temporaryDirectories.push(root)
	const main = join(root, 'main')
	const worktree = join(root, 'feature')
	mkdirSync(main)
	git(main, 'init', '-q', '-b', 'trunk')
	writeFileSync(join(main, 'README.md'), 'hello\n')
	git(main, 'add', 'README.md')
	git(main, 'commit', '-q', '-m', 'initial')
	git(main, 'worktree', 'add', '-q', '-b', 'feature', worktree)
	return { root, main, worktree }
}

const run = <A, E>(effect: Effect.Effect<A, E, NodeServices.NodeServices>) =>
	Effect.runPromise(effect.pipe(Effect.provide(NodeServices.layer)))

const runExit = <A, E>(effect: Effect.Effect<A, E, NodeServices.NodeServices>) =>
	Effect.runPromise(effect.pipe(Effect.flip, Effect.provide(NodeServices.layer)))

afterEach(() => {
	for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('task worktrees', () => {
	it('reports linked worktrees and skips main checkouts, missing paths, and non-git directories', async () => {
		const { root, main, worktree } = createRepositoryWithWorktree()
		mkdirSync(join(worktree, 'src'))
		const plainDirectory = join(root, 'plain')
		mkdirSync(plainDirectory)

		const result = await run(
			inspectTaskWorktrees({
				directories: [main, worktree, join(worktree, 'src'), join(root, 'missing'), plainDirectory],
			}),
		)

		expect(result).toEqual([
			{ path: worktree, commonGitDirectory: join(main, '.git'), branch: 'feature', changes: [] },
		])
	})

	it('lists uncommitted and untracked changes', async () => {
		const { worktree } = createRepositoryWithWorktree()
		writeFileSync(join(worktree, 'README.md'), 'changed\n')
		writeFileSync(join(worktree, 'notes.txt'), 'new\n')

		const [inspected] = await run(inspectTaskWorktrees({ directories: [worktree] }))

		expect(inspected?.changes).toEqual([' M README.md', '?? notes.txt'])
	})

	it('removes a clean worktree and keeps its branch', async () => {
		const { main, worktree } = createRepositoryWithWorktree()

		await run(removeTaskWorktree({ path: worktree, force: false }))

		expect(existsSync(worktree)).toBe(false)
		expect(git(main, 'branch', '--list', 'feature').trim()).toBe('feature')
		expect(git(main, 'worktree', 'list', '--porcelain')).not.toContain(worktree)
	})

	it('refuses a worktree with changes unless forced', async () => {
		const { worktree } = createRepositoryWithWorktree()
		writeFileSync(join(worktree, 'notes.txt'), 'new\n')

		const error = await runExit(removeTaskWorktree({ path: worktree, force: false }))
		expect(error._tag).toBe('TaskWorktreeError')
		expect(existsSync(join(worktree, 'notes.txt'))).toBe(true)

		await run(removeTaskWorktree({ path: worktree, force: true }))
		expect(existsSync(worktree)).toBe(false)
	})

	it('never removes a main checkout', async () => {
		const { main } = createRepositoryWithWorktree()

		const error = await runExit(removeTaskWorktree({ path: main, force: true }))

		expect(error).toMatchObject({ _tag: 'TaskWorktreeError', message: 'Not a linked git worktree' })
		expect(existsSync(join(main, 'README.md'))).toBe(true)
	})
})
