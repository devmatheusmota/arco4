import type { ArcoBoardLivePane } from '../../../../shared/arco-board/arco-board-ipc-types'
import type { TerminalPaneRevealTarget } from '../../../../shared/workspace-layout/terminal-surfaces/terminal-pane-reveal'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'

/**
 * Where a task's pane (its paneKey) lives now: a tab of this window, or a live pane the arco
 * listener knows (a background launch has no tab until its workspace is shown); null once gone.
 */
export function arcoSessionTarget(
  tabsByWorktree: Readonly<Record<string, readonly Pick<TerminalTab, 'id'>[]>>,
  livePanes: Readonly<Record<string, ArcoBoardLivePane>>,
  paneKey: string
): TerminalPaneRevealTarget | null {
  const live = livePanes[paneKey]
  if (live) {
    return { ...live, executionHostId: null }
  }
  const parsed = parsePaneKey(paneKey)
  if (!parsed) {
    return null
  }
  for (const [worktreeId, tabs] of Object.entries(tabsByWorktree)) {
    if (tabs.some((tab) => tab.id === parsed.tabId)) {
      return { worktreeId, tabId: parsed.tabId, leafId: parsed.leafId, executionHostId: null }
    }
  }
  return null
}
