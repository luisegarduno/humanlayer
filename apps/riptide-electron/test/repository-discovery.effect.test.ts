import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import * as NodeServices from '@effect/platform-node/NodeServices'
import { afterEach, describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'

import { inspectSelectedGitRepository } from '../src/repository-discovery/repository-discovery.layer'

const temporaryDirectories: string[] = []

afterEach(() => {
	for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function git(directory: string, ...args: string[]) {
	return execFileSync('git', ['-C', directory, ...args], { encoding: 'utf8' }).trim()
}

/** A clone whose `origin/HEAD` points at `main` while `develop` is checked out locally. */
function cloneOnDevelop() {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'riptide-electron-discovery-')))
	temporaryDirectories.push(root)
	const origin = join(root, 'origin')
	const clone = join(root, 'clone')
	execFileSync('git', ['init', '-q', '-b', 'main', origin])
	git(origin, 'config', 'user.email', 'test@example.com')
	git(origin, 'config', 'user.name', 'Discovery Test')
	writeFileSync(join(origin, 'README.md'), 'main\n')
	git(origin, 'add', '.')
	git(origin, 'commit', '-q', '-m', 'main')
	git(origin, 'checkout', '-q', '-b', 'develop')
	writeFileSync(join(origin, 'README.md'), 'develop\n')
	git(origin, 'commit', '-q', '-am', 'develop')
	git(origin, 'checkout', '-q', 'main')
	execFileSync('git', ['clone', '-q', origin, clone])
	git(clone, 'checkout', '-q', 'develop')
	return clone
}

const inspect = (directory: string) =>
	Effect.runPromise(inspectSelectedGitRepository({ directory }).pipe(Effect.provide(NodeServices.layer)))

describe('inspectSelectedGitRepository', () => {
	it('starts worktrees from the checked-out branch, not the remote default', async () => {
		const clone = cloneOnDevelop()
		expect(git(clone, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD')).toBe('origin/main')

		const { selectedRepository } = await inspect(clone)

		expect(selectedRepository).toMatchObject({
			defaultRemote: 'origin',
			defaultBranch: 'develop',
			sourceRef: 'develop',
		})
	})

	it('starts worktrees from HEAD when the checkout is detached', async () => {
		const clone = cloneOnDevelop()
		git(clone, 'checkout', '-q', '--detach')

		const { selectedRepository } = await inspect(clone)

		expect(selectedRepository).toMatchObject({ defaultBranch: 'main', sourceRef: 'HEAD' })
	})
})
