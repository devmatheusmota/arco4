import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { getIndexedAllWorktrees } from '@/store/slices/worktrees/listing/worktree-catalog-index'
import { findWorktreeByPath } from '@/store/slices/worktrees/listing/worktree-head-identity-apply'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  parseFailedCleanupConflictPath,
  toWorktreeRemovalTarget
} from '../../../../../../shared/worktree/removal/removal'
import { runWorktreeDeleteWithToast } from './run-worktree-delete-with-toast'

/** A refusal naming a workspace whose delete failed partway offers to retry that delete. */
export function showWorktreeRefusalToast(message: string): void {
  const path = parseFailedCleanupConflictPath(message)
  const leftover = path
    ? findWorktreeByPath(
        getIndexedAllWorktrees(selectWorktreesByRepo(useAppStore.getState())),
        path
      )
    : undefined
  if (!leftover) {
    toast.error(message)
    return
  }
  toast.error(message, {
    // The retry is the way out, so the toast waits for it.
    duration: Infinity,
    action: {
      label: translate('auto.components.sidebar.delete.worktree.flow.retryDelete', 'Retry Delete'),
      onClick: () =>
        void runWorktreeDeleteWithToast(toWorktreeRemovalTarget(leftover), leftover.displayName)
    }
  })
}
