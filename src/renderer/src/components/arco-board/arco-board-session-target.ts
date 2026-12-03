import type { TerminalPaneRevealTarget } from '../../../../shared/workspace-layout/terminal-surfaces/terminal-pane-reveal'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'

/** Where a task's pane (its paneKey) lives now; null once its tab is gone. */
export function arcoSessionTarget(
  tabsByWorktree: Readonly<Record<string, readonly Pick<TerminalTab, 'id'>[]>>,
  paneKey: string
): TerminalPaneRevealTarget | null {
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
