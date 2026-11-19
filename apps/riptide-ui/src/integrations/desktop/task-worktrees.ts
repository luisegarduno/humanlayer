import type { TaskWorktree } from '@humanlayer/riptide-electron-rpc'

import { resolveLocalPath } from '@/integrations/desktop/filesystem'
import * as electronTaskWorktrees from '@/integrations/electron/task-worktrees'
import { isElectron } from '@/lib/utils'

export type { TaskWorktree } from '@humanlayer/riptide-electron-rpc'

/** True when this host can inspect and remove task worktrees. Only the Electron app can. */
export function supportsTaskWorktreeRemoval(): boolean {
	return isElectron()
}

/** Linked git worktrees on this device that contain any of the directories. Empty where unsupported. */
export async function inspectTaskWorktrees(directories: ReadonlyArray<string>): Promise<ReadonlyArray<TaskWorktree>> {
	if (!isElectron() || directories.length === 0) return []
	const resolved = await Promise.all(directories.map((directory) => resolveLocalPath(directory)))
	return electronTaskWorktrees.inspectTaskWorktrees(resolved)
}

/** Remove a linked worktree, keeping its branch. `force` also deletes uncommitted and untracked changes. */
export async function removeTaskWorktree(input: { path: string; force: boolean }): Promise<void> {
	if (!isElectron()) throw new Error('Worktrees can only be deleted from the HumanLayer desktop app.')
	return electronTaskWorktrees.removeTaskWorktree(input)
}
