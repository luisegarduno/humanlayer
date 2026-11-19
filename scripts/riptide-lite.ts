/**
 * `bun --bun run riptide:lite` — run HumanLayer for one person on this machine with only the
 * ports it needs, all on 127.0.0.1. Use it with the packaged desktop app, which bundles the UI
 * and the daemon. See LITE-MODE.md.
 *
 *   bun --bun run riptide:lite             start (Postgres, Electric, Redis, Durable Streams, MinIO, API, sync proxy, Caddy)
 *   bun --bun run riptide:lite --minimal   start without Durable Streams and MinIO (no live agent output; not recommended)
 *   bun --bun run riptide:lite --print     show the plan and the Caddyfile, start nothing
 *   bun --bun run riptide:lite --down      stop the lite containers
 *   bun --bun run riptide:lite:package:linux
 *                                          rebuild the Linux AppImage against the lite addresses and
 *                                          replace the copy in RIPTIDE_LITE_APPIMAGE_DIR
 *                                          (default ~/Applications)
 *
 * Ctrl+C stops the API, sync proxy and Caddy. Containers keep running so the next start is fast;
 * stop them with --down.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { chmod, copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

import {
	LITE_COMPOSE_SERVICES,
	LiteConfigError,
	type LitePlan,
	planLite,
	planLiteAppBuild,
} from '../apps/devstack/src/lib/lite'

const repoRoot = resolve(import.meta.dirname, '..')
const args = new Set(process.argv.slice(2))
const minimal = args.has('--minimal')
const cloudDist = join(repoRoot, 'apps', 'riptide-cloud', 'dist')

/** Build the cloud web app with the lite addresses, so its links and sign-in use the lite port. */
async function buildCloud(plan: LitePlan): Promise<void> {
	console.log(`\nBuilding the cloud app for ${plan.cloud?.origin}`)
	await run('bun', ['--bun', 'run', '--cwd', 'apps/riptide-cloud', 'vite', 'build'], {
		...process.env,
		...plan.originEnv,
	})
	await writeFile(join(cloudDist, LITE_BUILD_MARKER), cloudBuildKey(plan))
}

// Records which addresses the cloud build was made for, so a build made for other addresses
// (a plain `bun run build`, or before a port change) is rebuilt instead of served.
const LITE_BUILD_MARKER = '.riptide-lite-build'
function cloudBuildKey(plan: LitePlan): string {
	return JSON.stringify(plan.routes.map((route) => route.origin))
}

function compose(...rest: string[]): string[] {
	const project = process.env.DEVSTACK_COMPOSE_PROJECT
	return [
		'compose',
		'-f',
		join(repoRoot, 'docker-compose.yaml'),
		'-f',
		join(repoRoot, 'docker-compose.lite.yaml'),
		...(project ? ['-p', project] : []),
		...rest,
	]
}

function run(command: string, commandArgs: string[], env: NodeJS.ProcessEnv = process.env): Promise<void> {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(command, commandArgs, { cwd: repoRoot, env, stdio: 'inherit' })
		child.once('error', reject)
		child.once('exit', (code) =>
			code === 0
				? resolvePromise()
				: reject(new Error(`${command} ${commandArgs.join(' ')} exited with ${code}`)),
		)
	})
}

function portIsFree(port: number): Promise<boolean> {
	return new Promise((resolvePromise) => {
		const server = createServer()
		server.unref()
		server.once('error', () => resolvePromise(false))
		server.listen(port, '127.0.0.1', () => server.close(() => resolvePromise(true)))
	})
}

function printPlan(plan: LitePlan): void {
	console.log(`\nLite mode${minimal ? ' (minimal)' : ''} opens these ports, all on 127.0.0.1:\n`)
	for (const port of plan.ports) console.log(`  ${String(port.port).padStart(5)}  ${port.service}`)
	console.log(`\nContainers: ${plan.composeServices.filter((service) => service !== 'minio-setup').join(', ')}`)
	console.log(
		`Routes: ${plan.routes.map((route) => `${route.origin} -> ${'root' in route ? route.root : route.backend}`).join(', ')}\n`,
	)
}

/** Prefix each line of a child's output with its name, like turbo does. */
function pipeWithPrefix(child: ChildProcess, name: string): void {
	for (const stream of [child.stdout, child.stderr]) {
		let pending = ''
		stream?.setEncoding('utf8')
		stream?.on('data', (chunk: string) => {
			const lines = (pending + chunk).split('\n')
			pending = lines.pop() ?? ''
			for (const line of lines) process.stdout.write(`${name.padEnd(6)}| ${line}\n`)
		})
	}
}

// Builds before the rename were called HumanLayerElectronLocal-*; match both so an old copy is replaced.
const APPIMAGE = /^HumanLayer(?:ElectronLocal)?-.*-x86_64\.AppImage$/

/**
 * Rebuild the Linux AppImage against the lite addresses, then replace the copy in
 * RIPTIDE_LITE_APPIMAGE_DIR (default ~/Applications).
 */
async function packageLinux(): Promise<void> {
	const origins = planLiteAppBuild(process.env)
	console.log('\nBuilding the AppImage with:')
	for (const [name, value] of Object.entries(origins)) console.log(`  ${name}=${value}`)
	const releaseDir = join(repoRoot, 'apps', 'riptide-electron', 'release')
	await rm(releaseDir, { recursive: true, force: true })
	await run('bun', ['--bun', 'run', 'riptide:electron:package:linux'], { ...process.env, ...origins })

	const built = (await readdir(releaseDir)).filter((name) => APPIMAGE.test(name))
	if (built.length !== 1) throw new Error(`Expected one AppImage in ${releaseDir}, found ${built.length}`)
	const configuredDir = process.env.RIPTIDE_LITE_APPIMAGE_DIR
	const appsDir = configuredDir
		? resolve(configuredDir.replace(/^~(?=$|\/)/, homedir()))
		: join(homedir(), 'Applications')
	await mkdir(appsDir, { recursive: true })
	for (const old of (await readdir(appsDir)).filter((name) => APPIMAGE.test(name))) {
		await rm(join(appsDir, old))
	}
	const target = join(appsDir, built[0]!)
	await copyFile(join(releaseDir, built[0]!), target)
	await chmod(target, 0o755)
	console.log(`\nInstalled ${target}.`)

	const plan = planLite(process.env, { cloudDist })
	if (plan.cloud) await buildCloud(plan)
	console.log('\nStart lite mode and open the app.')
}

async function main(): Promise<void> {
	if (args.has('--package-linux')) {
		await packageLinux()
		return
	}

	if (args.has('--down')) {
		await run('docker', compose('stop', ...LITE_COMPOSE_SERVICES))
		return
	}

	const plan = planLite(process.env, { minimal, cloudDist })
	const caddyDir = join(homedir(), '.humanlayer', 'riptide', 'lite', process.env.DEVSTACK_ID ?? 'default')
	const caddyfilePath = join(caddyDir, 'Caddyfile')

	if (args.has('--print')) {
		printPlan(plan)
		console.log(plan.caddyfile)
		return
	}

	// The shared devstack Caddy (from `bun run riptide` or `riptide:electron`) and the Linux SSH tunnel
	// use the same ports.
	for (const port of plan.ports.filter((entry) => entry.service === 'Caddy (https)')) {
		if (!(await portIsFree(port.port))) {
			throw new Error(
				`Port ${port.port} is already in use, most likely by the SSH tunnel or the devstack Caddy from \`bun run riptide\`.\n` +
					`Stop it first, then run lite mode again.`,
			)
		}
	}

	printPlan(plan)

	if (plan.cloud) {
		const builtFor = await readFile(join(plan.cloud.dist, LITE_BUILD_MARKER), 'utf8').catch(() => undefined)
		// riptide:lite:package:linux rebuilds it after a code change.
		if (builtFor !== cloudBuildKey(plan)) await buildCloud(plan)
	}

	await run('docker', compose('up', '-d', '--wait', ...plan.composeServices.filter((s) => s !== 'minio-setup')))
	if (plan.composeServices.includes('minio-setup')) {
		await run('docker', compose('run', '--rm', '--no-deps', 'minio-setup'))
	}
	if (plan.stopComposeServices.length) {
		await run('docker', compose('stop', ...plan.stopComposeServices))
	}

	console.log('\nApplying database migrations')
	await run('bun', ['--bun', '--cwd', 'packages/db', 'drizzle-kit', 'migrate'])

	await mkdir(caddyDir, { recursive: true })
	await writeFile(caddyfilePath, plan.caddyfile, { mode: 0o600 })

	const children: Array<{ name: string; child: ChildProcess }> = []
	const start = (name: string, command: string, commandArgs: string[], env: NodeJS.ProcessEnv) => {
		const child = spawn(command, commandArgs, { cwd: repoRoot, env, stdio: ['ignore', 'pipe', 'pipe'] })
		pipeWithPrefix(child, name)
		children.push({ name, child })
		return child
	}

	start('caddy', 'caddy', ['run', '--adapter', 'caddyfile', '--config', caddyfilePath], process.env)
	start('api', 'bun', ['--bun', 'run', 'apps/riptide-api/src/index.ts'], {
		...process.env,
		...plan.originEnv,
		RIPTIDE_API_HOSTNAME: plan.api.hostname,
	})
	start('sync', 'bun', ['run', 'apps/riptide-electric-proxy/src/index.ts'], {
		...process.env,
		...plan.originEnv,
		RIPTIDE_ELECTRIC_PROXY_HOSTNAME: plan.electricProxy.hostname,
	})

	let stopping = false
	const stopAll = (code: number) => {
		if (stopping) return
		stopping = true
		for (const { child } of children) child.kill('SIGTERM')
		setTimeout(() => process.exit(code), 3_000).unref()
		Promise.all(children.map(({ child }) => new Promise((done) => child.once('exit', done)))).then(() =>
			process.exit(code),
		)
	}
	process.on('SIGINT', () => stopAll(0))
	process.on('SIGTERM', () => stopAll(0))
	for (const { name, child } of children) {
		child.once('exit', (code) => {
			if (stopping) return
			console.error(`\n${name} exited with ${code}. Stopping lite mode.`)
			stopAll(code ?? 1)
		})
	}

	console.log(
		'\nStarting the API, sync proxy and Caddy. Open the packaged HumanLayer app once the API logs that it is listening. Press Ctrl+C to stop.\n',
	)
}

main().catch((error: unknown) => {
	console.error(
		`\n${error instanceof LiteConfigError ? '' : 'Lite mode failed: '}${error instanceof Error ? error.message : String(error)}`,
	)
	process.exit(1)
})
