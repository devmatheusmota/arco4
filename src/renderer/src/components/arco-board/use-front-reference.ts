import { useAppStore } from '@/store'
import { selectKnownWorktreeById } from '@/store/workspaces/selection/known-worktree-selection'
import { frontReference } from '../../../../shared/arco-board/front-reference'
import { isFloatingWorkspaceId } from '../../../../shared/workspace/identity/floating-workspace-worktree'
import { parseWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

/**
 * The reference of the front a tab strip shows. A worktree is one front, named once, on its first
 * strip; on a project's own folder each strip's terminal tab is a front of its own. Folder and
 * floating workspaces are not fronts the board or `orca front close` can find, so they get none.
 */
export function useFrontReference(
  worktreeId: string,
  terminalTabId: string | null,
  firstStrip: boolean
): string | null {
  return useAppStore((state) => {
    if (isFloatingWorkspaceId(worktreeId) || parseWorkspaceKey(worktreeId)) {
      return null
    }
    const worktree = selectKnownWorktreeById(state, worktreeId)
    if (!worktree || (!worktree.isMainWorktree && !firstStrip)) {
      return null
    }
    return frontReference(worktree, terminalTabId)
  })
}
