import * as Effect from 'effect/Effect'

import { inspectTaskWorktrees, removeTaskWorktree } from '../../worktrees/task-worktrees'

export const inspectTaskWorktreesHandler = Effect.fn('rpc.inspect_task_worktrees')(function* (input: {
	readonly directories: ReadonlyArray<string>
}) {
	return yield* inspectTaskWorktrees(input)
})

export const removeTaskWorktreeHandler = Effect.fn('rpc.remove_task_worktree')(function* (input: {
	readonly path: string
	readonly force: boolean
}) {
	return yield* removeTaskWorktree(input)
})
