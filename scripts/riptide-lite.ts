/**
 * `bun --bun run riptide:lite` — run HumanLayer for one person on this machine with only the
 * ports it needs, all on 127.0.0.1. Use it with the packaged desktop app, which bundles the UI
 * and the daemon. See LITE-MODE.md.
 *
 *   bun --bun run riptide:lite             start (Postgres, Electric, Redis, Durable Streams, MinIO, API, sync proxy, Caddy)
 *   bun --bun run riptide:lite --minimal   start without Durable Streams and MinIO (no live agent output; not recommended)
 *   bun --bun run riptide:lite --print     show the plan and the Caddyfile, start nothing
 *   bun --bun run riptide:lite --down      stop the lite containers
 *   bun --bun run riptide:lite --app       start, open the packaged app, and stop everything
 *                                          (containers too) when the app closes. The HumanLayer
 *                                          menu entry runs this
 *   bun --bun run riptide:lite:install-launcher
 *                                          add the HumanLayer menu entry that runs --app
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
import { dirname, join, resolve } from 'node:path'

import {
	appLaunchEnv,
	dotenvKeys,
	LITE_COMPOSE_SERVICES,
	LiteConfigError,
	type LitePlan,
	planLite,
	planLiteAppBuild,
	renderLiteLauncher,
} from '../apps/devstack/src/lib/lite'

const repoRoot = resolve(import.meta.dirname, '..')
const args = new Set(process.argv.slice(2))
const minimal = args.has('--minimal')
const appMode = args.has('--app')
const liteHome = join(homedir(), '.humanlayer', 'riptide', 'lite')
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
		// stdin is ignored so a run from the menu entry, which has no terminal, behaves the same.
		const child = spawn(command, commandArgs, { cwd: repoRoot, env, stdio: ['ignore', 'inherit', 'inherit'] })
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
// The packaged app's executable inside the mounted AppImage, which outlives the AppImage process
// when the app was already open.
const APP_PROCESS = '/tmp/\\.mount_HumanL.*/HumanLayerElectronLocal'

/** RIPTIDE_LITE_APPIMAGE_DIR, default ~/Applications. */
function appImageDir(): string {
	const configuredDir = process.env.RIPTIDE_LITE_APPIMAGE_DIR
	return configuredDir ? resolve(configuredDir.replace(/^~(?=$|\/)/, homedir())) : join(homedir(), 'Applications')
}

async function findAppImage(): Promise<string> {
	const dir = appImageDir()
	const found = (await readdir(dir).catch(() => [])).filter((name) => APPIMAGE.test(name)).sort()
	if (!found.length) {
		throw new Error(`No HumanLayer AppImage in ${dir}. Build it with \`bun --bun run riptide:lite:package:linux\`.`)
	}
	return join(dir, found.at(-1)!)
}

/**
 * Add the HumanLayer menu entry. It runs a script that starts lite mode with --app, so one click
 * starts the services, opens the app, and stops everything when the app closes. The app's own
 * menu entry is hidden (NoDisplay in electron-builder.local.yml), so the menu shows one HumanLayer.
 */
async function installLauncher(): Promise<void> {
	const scriptPath = join(liteHome, 'launch.sh')
	const applicationsDir = join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'applications')
	const entryPath = join(applicationsDir, 'humanlayer-lite.desktop')
	const launcher = renderLiteLauncher({
		repoRoot,
		bunDir: dirname(process.execPath),
		scriptPath,
		logPath: join(liteHome, 'launcher.log'),
		iconName: 'HumanLayerElectronLocal',
	})
	await mkdir(liteHome, { recursive: true })
	await mkdir(applicationsDir, { recursive: true })
	await writeFile(scriptPath, launcher.script, { mode: 0o755 })
	await chmod(scriptPath, 0o755)
	await writeFile(entryPath, launcher.desktopEntry)
	await run('update-desktop-database', [applicationsDir]).catch(() => undefined)
	console.log(`\nInstalled the HumanLayer menu entry (${entryPath}).`)
	console.log(`It logs to ${join(liteHome, 'launcher.log')}.`)
}

async function waitForApi(port: number, timeoutMs = 90_000): Promise<void> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		const ok = await fetch(`http://127.0.0.1:${port}/health`)
			.then((response) => response.ok)
			.catch(() => false)
		if (ok) return
		await new Promise((done) => setTimeout(done, 250))
	}
	throw new Error(`The API did not answer on port ${port} within ${timeoutMs / 1000} seconds.`)
}

function appProcessRunning(): Promise<boolean> {
	return new Promise((done) => {
		const child = spawn('pgrep', ['-f', APP_PROCESS], { stdio: 'ignore' })
		child.once('error', () => done(false))
		child.once('exit', (code) => done(code === 0))
	})
}

/** Open the packaged app without the repo's .env values, which point at the dev servers. */
async function openApp(): Promise<ChildProcess> {
	const appImage = await findAppImage()
	const dotenv = await readFile(join(repoRoot, '.env'), 'utf8').catch(() => '')
	console.log(`\nOpening ${appImage}`)
	return spawn(appImage, [], {
		cwd: homedir(),
		env: appLaunchEnv(process.env, dotenvKeys(dotenv)),
		stdio: ['ignore', 'pipe', 'pipe'],
	})
}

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
	const appsDir = appImageDir()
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
	await installLauncher()
	console.log('\nOpen HumanLayer from the app menu.')
}

async function main(): Promise<void> {
	if (args.has('--package-linux')) {
		await packageLinux()
		return
	}

	if (args.has('--install-launcher')) {
		await installLauncher()
		return
	}

	if (args.has('--down')) {
		await run('docker', compose('stop', ...LITE_COMPOSE_SERVICES))
		return
	}

	const plan = planLite(process.env, { minimal, cloudDist })
	const caddyDir = join(liteHome, process.env.DEVSTACK_ID ?? 'default')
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
			if (appMode) {
				// Most likely lite mode is already running (a second click on the menu entry).
				// Opening the app again focuses its window.
				console.log(`Port ${port.port} is in use, so lite mode is probably running already. Opening the app.`)
				const app = await openApp()
				pipeWithPrefix(app, 'app')
				await new Promise((done) => app.once('exit', done))
				return
			}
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
	const stopAll = (code: number, stopContainers = false) => {
		if (stopping) return
		stopping = true
		for (const { child } of children) child.kill('SIGTERM')
		const exited = Promise.all(
			children.map(({ child }) =>
				child.exitCode !== null ? undefined : new Promise((done) => child.once('exit', done)),
			),
		)
		const timeout = new Promise((done) => setTimeout(done, 3_000).unref())
		void Promise.race([exited, timeout])
			.then(async () => {
				if (!stopContainers) return
				console.log('\nStopping the containers')
				await run('docker', compose('stop', ...LITE_COMPOSE_SERVICES))
			})
			.catch((error: unknown) => console.error(error instanceof Error ? error.message : String(error)))
			.finally(() => process.exit(code))
	}
	process.on('SIGINT', () => stopAll(0))
	process.on('SIGTERM', () => stopAll(0, appMode))
	for (const { name, child } of children) {
		child.once('exit', (code) => {
			if (stopping) return
			console.error(`\n${name} exited with ${code}. Stopping lite mode.`)
			stopAll(code ?? 1, appMode)
		})
	}

	if (!appMode) {
		console.log(
			'\nStarting the API, sync proxy and Caddy. Open the packaged HumanLayer app once the API logs that it is listening. Press Ctrl+C to stop.\n',
		)
		return
	}

	console.log('\nStarting the API, sync proxy and Caddy. The app opens once the API answers.\n')
	let app: ChildProcess
	try {
		await waitForApi(plan.api.port)
		app = await openApp()
	} catch (error) {
		console.error(`\n${error instanceof Error ? error.message : String(error)}`)
		stopAll(1, true)
		return
	}
	pipeWithPrefix(app, 'app')
	app.once('exit', async () => {
		if (stopping) return
		// If the app was already open, the new process hands over to it and exits at once.
		// Keep running until that window closes too.
		while (await appProcessRunning()) await new Promise((done) => setTimeout(done, 2_000))
		console.log('\nThe app closed. Stopping lite mode.')
		stopAll(0, true)
	})
}

main().catch((error: unknown) => {
	console.error(
		`\n${error instanceof LiteConfigError ? '' : 'Lite mode failed: '}${error instanceof Error ? error.message : String(error)}`,
	)
	process.exit(1)
})
