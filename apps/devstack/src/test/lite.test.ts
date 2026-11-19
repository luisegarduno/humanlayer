import { describe, expect, it } from 'vitest'

import { LiteConfigError, planLite, planLiteAppBuild } from '../lib/lite'

const env = {
	RIPTIDE_API_PORT: '41002',
	RIPTIDE_ELECTRIC_PROXY_PORT: '41003',
	DEVSTACK_POSTGRES_PORT: '41007',
	DEVSTACK_ELECTRIC_PORT: '41008',
	DEVSTACK_REDIS_PORT: '41020',
	DEVSTACK_DURABLE_STREAMS_PORT: '41010',
	DEVSTACK_MINIO_API_PORT: '41011',
	DEVSTACK_MINIO_CONSOLE_PORT: '41012',
	RIPTIDE_UI_PORT: '41000',
	RIPTIDE_CLOUD_PORT: '41001',
	VITE_PUBLIC_RIPTIDE_API_ORIGIN: 'https://api.test.localhost',
	VITE_PUBLIC_SYNC_ORIGIN: 'https://sync.test.localhost',
	S3_ARTIFACTS_ENDPOINT: 'https://s3.test.localhost',
}

describe('planLite', () => {
	it('opens only the backend ports and one https port, all on loopback', () => {
		const plan = planLite(env)

		expect(plan.ports.map((port) => port.port).sort()).toEqual(
			[41002, 41003, 41007, 41008, 41010, 41011, 41020, 443].sort(),
		)
		expect(plan.ports.every((port) => port.host === '127.0.0.1')).toBe(true)
		// Dev servers, devtools and the MinIO console stay closed.
		for (const closed of [41000, 41001, 41012, 80, 2019, 9222]) {
			expect(plan.ports.map((port) => port.port)).not.toContain(closed)
		}
		expect(plan.composeServices).toEqual([
			'postgres',
			'electric',
			'redis',
			'durable-streams',
			'minio',
			'minio-setup',
		])
		expect(plan.stopComposeServices).toEqual([])
	})

	it('drops Durable Streams and MinIO in minimal mode, and stops their containers', () => {
		const plan = planLite(env, { minimal: true })

		expect(plan.composeServices).toEqual(['postgres', 'electric', 'redis'])
		expect(plan.stopComposeServices).toEqual(['durable-streams', 'minio', 'minio-setup'])
		expect(plan.ports.map((port) => port.port)).not.toContain(41010)
		expect(plan.ports.map((port) => port.port)).not.toContain(41011)
		expect(plan.caddyfile).not.toContain('s3.test.localhost')
	})

	it('renders a Caddyfile with no admin API, no HTTP listener and a loopback bind', () => {
		const { caddyfile } = planLite(env)

		expect(caddyfile).toContain('admin off')
		expect(caddyfile).toContain('auto_https disable_redirects')
		expect(caddyfile).toContain('default_bind 127.0.0.1 [::1]')
		expect(caddyfile).toContain('https://api.test.localhost {\n\treverse_proxy 127.0.0.1:41002')
		expect(caddyfile).toContain('https://sync.test.localhost {\n\treverse_proxy 127.0.0.1:41003')
		expect(caddyfile).toContain('https://s3.test.localhost {\n\treverse_proxy 127.0.0.1:41011')
		for (const host of ['app.', 'cloud.', 'docs.', 'admin-api.', 'devstack.localhost']) {
			expect(caddyfile).not.toContain(host)
		}
	})

	it('listens on the port in the origin when it is not 443', () => {
		const plan = planLite(
			{
				...env,
				VITE_PUBLIC_RIPTIDE_API_ORIGIN: 'https://api.test.localhost:8443',
				VITE_PUBLIC_SYNC_ORIGIN: 'https://sync.test.localhost:8443',
			},
			{ minimal: true },
		)

		expect(plan.ports.filter((port) => port.service === 'Caddy (https)').map((port) => port.port)).toEqual([8443])
		expect(plan.caddyfile).toContain('https://api.test.localhost:8443 {')
	})

	it('moves every route to RIPTIDE_LITE_HTTPS_PORT and hands the new origins to the servers', () => {
		const plan = planLite({ ...env, RIPTIDE_LITE_HTTPS_PORT: '8443' })

		expect(plan.ports.filter((port) => port.service === 'Caddy (https)').map((port) => port.port)).toEqual([8443])
		expect(plan.routes.map((route) => route.origin)).toEqual([
			'https://api.test.localhost:8443',
			'https://sync.test.localhost:8443',
			'https://s3.test.localhost:8443',
		])
		expect(plan.originEnv).toMatchObject({
			RIPTIDE_API_ORIGIN: 'https://api.test.localhost:8443',
			RIPTIDE_SYNC_ORIGIN: 'https://sync.test.localhost:8443',
			S3_ARTIFACTS_ENDPOINT: 'https://s3.test.localhost:8443',
		})
		expect(planLite(env).originEnv).toEqual({})
	})

	it('builds the app against the lite port', () => {
		expect(
			planLiteAppBuild({
				...env,
				VITE_PUBLIC_CLOUD_ORIGIN: 'https://cloud.test.localhost',
				RIPTIDE_LITE_HTTPS_PORT: '47448',
			}),
		).toEqual({
			VITE_PUBLIC_RIPTIDE_API_ORIGIN: 'https://api.test.localhost:47448',
			VITE_PUBLIC_SYNC_ORIGIN: 'https://sync.test.localhost:47448',
			VITE_PUBLIC_CLOUD_ORIGIN: 'https://cloud.test.localhost:47448',
		})
	})

	it('serves the built cloud app on the lite port when RIPTIDE_LITE_CLOUD is on, with no new port', () => {
		const withCloud = {
			...env,
			VITE_PUBLIC_CLOUD_ORIGIN: 'https://cloud.test.localhost',
			RIPTIDE_LITE_HTTPS_PORT: '47448',
		}
		const off = planLite(withCloud)
		const on = planLite({ ...withCloud, RIPTIDE_LITE_CLOUD: '1' }, { cloudDist: '/repo/apps/riptide-cloud/dist' })

		expect(off.cloud).toBeUndefined()
		expect(on.cloud).toEqual({
			dist: '/repo/apps/riptide-cloud/dist',
			origin: 'https://cloud.test.localhost:47448',
		})
		expect(on.ports).toEqual(off.ports)
		expect(on.caddyfile).toContain(
			'https://cloud.test.localhost:47448 {\n\troot * "/repo/apps/riptide-cloud/dist"\n\ttry_files {path} /index.html\n\tfile_server\n}',
		)
		// The API sends connect flows (GitHub) back to the cloud origin, so it moves with the port.
		expect(off.originEnv.CLOUD_ORIGIN).toBe('https://cloud.test.localhost:47448')
	})

	it('explains that the cloud toggle needs a cloud origin', () => {
		expect(() => planLite({ ...env, RIPTIDE_LITE_CLOUD: 'true' })).toThrow(/VITE_PUBLIC_CLOUD_ORIGIN/)
	})

	it('explains how to fix a missing devstack value', () => {
		const { RIPTIDE_API_PORT: _, ...missing } = env
		expect(() => planLite(missing)).toThrow(LiteConfigError)
		expect(() => planLite(missing)).toThrow(/devstack sync/)
	})

	it('rejects a plain http origin', () => {
		expect(() => planLite({ ...env, VITE_PUBLIC_SYNC_ORIGIN: 'http://sync.test.localhost' })).toThrow(/https/)
	})
})
