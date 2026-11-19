import type { TaskWorktree } from '@humanlayer/riptide-electron-rpc'

import { electronClientRuntime } from '@/effects/electron-rpc/electron-client-runtime'
import { ElectronRpcClient } from '@/effects/electron-rpc/electron-rpc-client.service'

export const inspectTaskWorktrees = (directories: ReadonlyArray<string>): Promise<ReadonlyArray<TaskWorktree>> =>
	electronClientRuntime.runPromise(ElectronRpcClient.use((client) => client.InspectTaskWorktrees({ directories })))

export const removeTaskWorktree = (input: { path: string; force: boolean }): Promise<void> =>
	electronClientRuntime.runPromise(ElectronRpcClient.use((client) => client.RemoveTaskWorktree(input)))
