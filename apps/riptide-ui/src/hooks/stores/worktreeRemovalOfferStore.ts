import { create } from 'zustand'

import { supportsTaskWorktreeRemoval } from '@/integrations/desktop/task-worktrees'

export interface WorktreeRemovalOfferTarget {
	taskId: string
	taskName: string
	/** Distinguishes repeat offers for the same task (archive, undo, archive again). */
	offeredAt: number
}

interface WorktreeRemovalOfferState {
	target: WorktreeRemovalOfferTarget | null
	offer: (target: Omit<WorktreeRemovalOfferTarget, 'offeredAt'>) => void
	dismiss: () => void
}

/**
 * Which archived task the "Delete worktree?" dialog is offered for. Archive
 * call sites set it; `WorktreeRemovalOfferHost` inspects the task's worktrees on
 * this device and opens the dialog only when there is one to delete.
 */
export const useWorktreeRemovalOfferStore = create<WorktreeRemovalOfferState>((set) => ({
	target: null,
	offer: (target) => set({ target: { ...target, offeredAt: Date.now() } }),
	dismiss: () => set({ target: null }),
}))

/** Offer to delete an archived task's worktree. A no-op outside the desktop app. */
export function offerTaskWorktreeRemoval(target: { taskId: string; taskName: string }): void {
	if (!supportsTaskWorktreeRemoval()) return
	useWorktreeRemovalOfferStore.getState().offer(target)
}
