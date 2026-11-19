import * as Rpc from 'effect/rpc/Rpc'
import * as Schema from 'effect/Schema'

/**
 * A linked git worktree found on this host. Main checkouts are never reported,
 * so every entry is safe to offer for removal.
 */
export const TaskWorktree = Schema.Struct({
	/** Canonical worktree root (`git rev-parse --show-toplevel`). */
	path: Schema.String,
	/** Shared git directory of the repository the worktree belongs to. */
	commonGitDirectory: Schema.String,
	/** Checked-out branch, or undefined for a detached HEAD. */
	branch: Schema.optional(Schema.String),
	/** `git status --porcelain` lines: uncommitted and untracked changes that removal would delete. */
	changes: Schema.Array(Schema.String),
})
export type TaskWorktree = typeof TaskWorktree.Type

export class TaskWorktreeError extends Schema.TaggedError<TaskWorktreeError>()('TaskWorktreeError', {
	path: Schema.String,
	message: Schema.String,
}) {}

/**
 * Resolve directories (session working directories, workspace repo paths) to
 * the linked worktrees that contain them. Missing directories, non-git
 * directories, and main checkouts are skipped. Results are de-duplicated.
 */
export class InspectTaskWorktrees extends Rpc.make('InspectTaskWorktrees', {
	payload: { directories: Schema.Array(Schema.String) },
	success: Schema.Array(TaskWorktree),
	error: TaskWorktreeError,
}) {}

/**
 * Remove one linked worktree with `git worktree remove`. The branch is kept.
 * Without `force`, git refuses when the worktree has uncommitted or untracked
 * changes, so callers pass `force` only after the user saw those changes.
 */
export class RemoveTaskWorktree extends Rpc.make('RemoveTaskWorktree', {
	payload: { path: Schema.String, force: Schema.Boolean },
	success: Schema.Void,
	error: TaskWorktreeError,
}) {}
