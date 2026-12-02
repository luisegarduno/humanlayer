import { execFile } from 'node:child_process'
import { access, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { parseSessionFromTrailer, useHermeticGitConfig } from '@humanlayer/git-attribution/testing'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { orgTelemetryCache } from '@/lib/org-telemetry-settings'

import { commitAttributionEnv, isCommitAttributionEnabled } from './commit-attribution'

// Isolate every `git` call below from the developer's global/system gitconfig (see the helper).
useHermeticGitConfig()

// The write side lives in the state dir (the env-hosted hooks dir) — pin it per suite run so
// arming never touches the developer's real ~/.humanlayer.
let stateDir: string
let priorStateDir: string | undefined
beforeAll(async () => {
	priorStateDir = process.env.RIPTIDE_STATE_DIR
	stateDir = await mkdtemp(join(tmpdir(), 'commit-attribution-state-'))
	process.env.RIPTIDE_STATE_DIR = stateDir
})
afterAll(async () => {
	if (priorStateDir === undefined) delete process.env.RIPTIDE_STATE_DIR
	else process.env.RIPTIDE_STATE_DIR = priorStateDir
	await rm(stateDir, { recursive: true, force: true })
})

const sh = promisify(execFile)
const fileExists = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	)
const git = (cwd: string, args: string[], env?: NodeJS.ProcessEnv) =>
	sh('git', args, { cwd, env: env ?? process.env }).then((r) => r.stdout.trim())

const SESSION_ID = '018f9c2e-7a3b-7c1d-9e2f-3a4b5c6d7e8f'

const tempDirs: string[] = []

async function makeRepo(): Promise<string> {
	// realpath: Windows tmpdir() hands out the DOS 8.3 short form while git reports long-form paths.
	const dir = await realpath(await mkdtemp(join(tmpdir(), 'commit-attribution-repo-')))
	tempDirs.push(dir)
	await git(dir, ['init', '-q'])
	await git(dir, ['config', 'user.email', 'dev@example.com'])
	await git(dir, ['config', 'user.name', 'Dev'])
	await writeFile(join(dir, 'seed.txt'), 'seed\n')
	await git(dir, ['add', '.'])
	await git(dir, ['commit', '-q', '-m', 'seed'])
	return dir
}

/** Full commit message body for a ref (the trailer block lives here). */
const bodyOf = (repo: string, ref: string, env?: NodeJS.ProcessEnv) =>
	git(repo, ['show', '-s', '--format=%b', ref], env)

describe('daemon commit attribution (env-hosted hooks)', () => {
	beforeEach(() => {
		orgTelemetryCache.set({ commitTrackingEnabled: true, prTrackingEnabled: false })
	})

	afterEach(async () => {
		orgTelemetryCache.reset()
		await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
	})

	it('is OFF with the org opt-in unset: no env, no hook', async () => {
		orgTelemetryCache.reset()
		const repo = await makeRepo()

		expect(isCommitAttributionEnabled()).toBe(false)
		expect(await commitAttributionEnv(SESSION_ID, { cwd: repo })).toEqual({})
		expect(await fileExists(join(repo, '.git', 'hooks', 'prepare-commit-msg'))).toBe(false)
		expect(await fileExists(join(repo, '.git', 'humanlayer-session'))).toBe(false)
	})

	it('the org opt-in is the whole gate', () => {
		orgTelemetryCache.set({ commitTrackingEnabled: true, prTrackingEnabled: false })
		expect(isCommitAttributionEnabled()).toBe(true)
		orgTelemetryCache.set({ commitTrackingEnabled: false, prTrackingEnabled: false })
		expect(isCommitAttributionEnabled()).toBe(false)
	})

	it('hands back only the session id: no trailer URL, no hook env, repo untouched', async () => {
		const repo = await makeRepo()

		const attrEnv = await commitAttributionEnv(SESSION_ID, { cwd: repo })

		expect(attrEnv).toEqual({ HUMANLAYER_SESSION_ID: SESSION_ID })
		expect(await fileExists(join(repo, '.git', 'hooks', 'prepare-commit-msg'))).toBe(false)
	})

	it('never stamps a HumanLayer-Session trailer on an agent commit', async () => {
		const repo = await makeRepo()
		const attrEnv = await commitAttributionEnv(SESSION_ID, { cwd: repo })
		const agentEnv = { ...process.env, ...attrEnv }

		await writeFile(join(repo, 'agent.txt'), 'agent work\n')
		await git(repo, ['add', '.'], agentEnv)
		await git(repo, ['commit', '-q', '-m', 'agent: did the thing'], agentEnv)

		const body = await bodyOf(repo, 'HEAD', agentEnv)
		expect(body).not.toMatch(/HumanLayer-Session/i)
		expect(parseSessionFromTrailer(body)).toBeUndefined()
	})
})
