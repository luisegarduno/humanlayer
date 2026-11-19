import { eq, useLiveQuery } from '@tanstack/react-db'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { DeleteWorktreeConfirmDialog } from '@/components/DeleteWorktreeConfirmDialog'
import { useSync } from '@/components/providers/SyncProvider'
import { useWorktreeRemovalOfferStore } from '@/hooks/stores/worktreeRemovalOfferStore'
import { resolveLocalPath } from '@/integrations/desktop/filesystem'
import { getHostId } from '@/integrations/desktop/host'
import { inspectTaskWorktrees, removeTaskWorktree } from '@/integrations/desktop/task-worktrees'
import { logger } from '@/lib/logger'
import { collectTaskWorktreeDirectories, excludeWorktreesInUse } from '@/lib/task-worktree-cleanup'

const errorMessage = (error: unknown): string => {
	if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
		return error.message
	}
	return String(error)
}

/**
 * App-wide host for the "Delete worktree?" offer that follows archiving a task.
 * Archive call sites only record which task was archived; this component finds
 * the task's linked worktrees on this device and opens the dialog when there is
 * at least one. Nothing is shown for tasks without a local worktree, on remote
 * hosts, outside the desktop app, or once the archive is undone.
 */
export function WiredDeleteWorktreeDialog() {
	const target = useWorktreeRemovalOfferStore((state) => state.target)
	const dismiss = useWorktreeRemovalOfferStore((state) => state.dismiss)
	const { sessionsCollection, tasksCollection } = useSync()
	const [isDeleting, setIsDeleting] = useState(false)

	const taskId = target?.taskId
	const { data: taskRows } = useLiveQuery(
		(query) => {
			if (!taskId) return undefined
			return query.from({ task: tasksCollection }).where(({ task }) => eq(task.id, taskId))
		},
		[tasksCollection, taskId],
	)
	const task = taskRows?.[0]

	const { data: worktrees } = useQuery({
		queryKey: ['task-worktree-removal-offer', target?.taskId, target?.offeredAt],
		enabled: target !== null,
		staleTime: Infinity,
		gcTime: 0,
		retry: false,
		queryFn: async () => {
			if (!target) return []
			const hostId = await getHostId()
			if (!hostId) return []
			const sessions = await Promise.all(
				sessionsCollection.toArray.map(async (session) => ({
					task_id: session.task_id,
					host_id: session.host_id,
					working_directory: await resolveLocalPath(session.working_directory),
					archived: session.archived,
				})),
			)
			const archivedTask = tasksCollection.toArray.find((candidate) => candidate.id === target.taskId)
			const directories = collectTaskWorktreeDirectories({
				taskId: target.taskId,
				hostId,
				sessions,
				workspaceState: archivedTask?.workspace_state,
			})
			try {
				const found = await inspectTaskWorktrees(directories)
				return excludeWorktreesInUse({ worktrees: found, taskId: target.taskId, hostId, sessions })
			} catch (error) {
				logger.warn('Could not inspect task worktrees', { taskId: target.taskId, error })
				return []
			}
		},
	})

	const open = target !== null && task?.archived === true && (worktrees?.length ?? 0) > 0

	const handleCancel = useCallback(() => dismiss(), [dismiss])

	const handleConfirm = useCallback(async () => {
		if (!target || !worktrees || worktrees.length === 0) return
		setIsDeleting(true)
		const failures: { path: string; message: string }[] = []
		for (const worktree of worktrees) {
			try {
				// Force only worktrees whose changes were listed in the dialog. If changes
				// appeared since, git refuses and the failure is reported instead.
				await removeTaskWorktree({ path: worktree.path, force: worktree.changes.length > 0 })
			} catch (error) {
				failures.push({ path: worktree.path, message: errorMessage(error) })
			}
		}
		setIsDeleting(false)
		dismiss()

		const deletedCount = worktrees.length - failures.length
		if (failures.length === 0) {
			toast.success(deletedCount === 1 ? 'Worktree deleted' : `${deletedCount} worktrees deleted`, {
				description: target.taskName,
			})
			return
		}
		for (const failure of failures) {
			logger.warn('Could not delete task worktree', { taskId: target.taskId, ...failure })
		}
		toast.error(
			failures.length === 1 ? 'Could not delete worktree' : `Could not delete ${failures.length} worktrees`,
			{
				description: `${failures.map((failure) => `${failure.path}: ${failure.message}`).join('\n')}\nThe task stays archived and the files are still there.`,
			},
		)
	}, [dismiss, target, worktrees])

	if (!target) return null

	return (
		<DeleteWorktreeConfirmDialog
			open={open}
			taskName={target.taskName}
			worktrees={worktrees ?? []}
			isDeleting={isDeleting}
			onConfirm={() => void handleConfirm()}
			onCancel={handleCancel}
		/>
	)
}
