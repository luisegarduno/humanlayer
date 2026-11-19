import { useHotkeys } from '@humanlayer/react-hotkeys-hook'
import { Button } from '@humanlayer/ui/components/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@humanlayer/ui/components/dialog'
import { KeyboardShortcut } from '@humanlayer/ui/components/keyboard-shortcut'
import { AlertTriangle, Trash2 } from 'lucide-react'
import { useCallback } from 'react'

import { HotkeyScopeBoundary } from '@/components/HotkeyScopeBoundary'
import { HOTKEY_SCOPES } from '@/hooks/hotkeys/scopes'
import type { TaskWorktree } from '@/integrations/desktop/task-worktrees'
import { worktreeChangePath } from '@/lib/task-worktree-cleanup'

const MAX_LISTED_CHANGES = 5

export interface DeleteWorktreeConfirmDialogProps {
	open: boolean
	taskName: string
	worktrees: ReadonlyArray<TaskWorktree>
	isDeleting: boolean
	onConfirm: () => void
	onCancel: () => void
}

const pluralize = (count: number, singular: string, plural: string) => `${count} ${count === 1 ? singular : plural}`

function WorktreeEntry({ worktree }: { worktree: TaskWorktree }) {
	const changeCount = worktree.changes.length
	const listedChanges = worktree.changes.slice(0, MAX_LISTED_CHANGES)
	const hiddenChangeCount = changeCount - listedChanges.length

	return (
		<li className="space-y-1.5 rounded-md border border-border/60 bg-muted/30 px-3 py-2">
			<div className="font-mono text-xs text-foreground break-all">{worktree.path}</div>
			<div className="text-xs text-muted-foreground">
				{worktree.branch ? (
					<>
						Branch <span className="font-mono">{worktree.branch}</span> stays
					</>
				) : (
					'Detached HEAD, no branch'
				)}
			</div>
			{changeCount > 0 ? (
				<div className="space-y-1 text-xs text-destructive">
					<div className="flex items-center gap-1.5 font-medium">
						<AlertTriangle className="h-3 w-3 shrink-0" />
						{pluralize(changeCount, 'uncommitted change', 'uncommitted changes')} will be lost
					</div>
					<ul className="space-y-0.5 pl-[18px] font-mono">
						{listedChanges.map((line) => (
							<li key={line} className="break-all">
								{worktreeChangePath(line)}
							</li>
						))}
						{hiddenChangeCount > 0 ? (
							<li className="font-sans">and {pluralize(hiddenChangeCount, 'more file', 'more files')}</li>
						) : null}
					</ul>
				</div>
			) : null}
		</li>
	)
}

/**
 * Pure "Delete worktree?" confirmation offered right after a task is archived,
 * when the task has linked git worktrees on this device. Archiving has already
 * happened; this dialog only decides whether the worktree folders go too.
 * Branches are always kept, and any uncommitted changes are listed before the
 * user confirms a delete that would discard them.
 */
export function DeleteWorktreeConfirmDialog({
	open,
	taskName,
	worktrees,
	isDeleting,
	onConfirm,
	onCancel,
}: DeleteWorktreeConfirmDialogProps) {
	const hasChanges = worktrees.some((worktree) => worktree.changes.length > 0)
	const isSingle = worktrees.length === 1

	const handleConfirm = useCallback(() => {
		if (isDeleting) return
		onConfirm()
	}, [isDeleting, onConfirm])

	const handleCancel = useCallback(() => {
		if (isDeleting) return
		onCancel()
	}, [isDeleting, onCancel])

	useHotkeys(
		'mod+enter',
		(e) => {
			e.preventDefault()
			e.stopPropagation()
			handleConfirm()
		},
		{
			enabled: open,
			enableOnFormTags: true,
			scopes: [HOTKEY_SCOPES.DELETE_WORKTREE_DIALOG],
		},
		[open, handleConfirm],
	)

	useHotkeys(
		'escape',
		(e) => {
			e.preventDefault()
			e.stopPropagation()
			handleCancel()
		},
		{
			enabled: open,
			enableOnFormTags: true,
			scopes: [HOTKEY_SCOPES.DELETE_WORKTREE_DIALOG],
		},
		[open, handleCancel],
	)

	return (
		<HotkeyScopeBoundary
			scope={HOTKEY_SCOPES.DELETE_WORKTREE_DIALOG}
			isActive={open}
			rootScopeDisabled={true}
			componentName="DeleteWorktreeConfirmDialog"
		>
			<Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && handleCancel()}>
				<DialogContent
					className="overflow-hidden"
					style={{ width: 'min(90%, 32rem)', maxWidth: 'min(90%, 32rem)' }}
					onEscapeKeyDown={(e) => e.preventDefault()}
					onPointerDownOutside={(e) => e.preventDefault()}
				>
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2 text-destructive text-base font-bold">
							<Trash2 className="h-4 w-4" />
							{isSingle ? 'Delete worktree?' : `Delete ${worktrees.length} worktrees?`}
						</DialogTitle>
						<DialogDescription asChild>
							<div className="space-y-3">
								<p>
									<span className="font-medium text-foreground">{taskName}</span> is archived.{' '}
									{isSingle
										? 'Its worktree is still on this device.'
										: 'Its worktrees are still on this device.'}{' '}
									Deleting removes the directory and keeps the branch, so committed work stays in the
									repository.
								</p>
								<ul className="space-y-2">
									{worktrees.map((worktree) => (
										<WorktreeEntry key={worktree.path} worktree={worktree} />
									))}
								</ul>
								{hasChanges ? (
									<p className="text-destructive">
										Commit or copy anything you need first. Uncommitted changes cannot be recovered
										after you delete.
									</p>
								) : null}
							</div>
						</DialogDescription>
					</DialogHeader>

					<DialogFooter className="flex justify-end gap-2 sm:justify-end">
						<Button variant="secondary" onClick={handleCancel} disabled={isDeleting}>
							{isSingle ? 'Keep worktree' : 'Keep worktrees'}
							<KeyboardShortcut size="xs" className="ml-1">
								Esc
							</KeyboardShortcut>
						</Button>
						<Button variant="destructive" onClick={handleConfirm} disabled={isDeleting}>
							<Trash2 className="h-3 w-3 mr-1" />
							{isDeleting ? 'Deleting…' : 'Delete'}
							<KeyboardShortcut size="xs" className="ml-1">
								{typeof navigator !== 'undefined' && navigator.platform.includes('Mac')
									? '⌘+Enter'
									: 'Ctrl+Enter'}
							</KeyboardShortcut>
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</HotkeyScopeBoundary>
	)
}
