import type { TerminalPaneRevealTarget } from '../../../../shared/workspace-layout/terminal-surfaces/terminal-pane-reveal'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import type { Worktree } from '../../../../shared/worktree/types'

/** A task's front is an Orca worktree; these are the ones open now, as one stable string. */
export function openFrontIdsKey(
  worktreesByRepo: Readonly<Record<string, readonly Pick<Worktree, 'id' | 'isArchived'>[]>>
): string {
  const ids: string[] = []
  for (const worktrees of Object.values(worktreesByRepo)) {
    for (const worktree of worktrees) {
      if (!worktree.isArchived) {
        ids.push(worktree.id)
      }
    }
  }
  return ids.sort().join('\n')
}

export function isFrontOpen(frontIdsKey: string, frontId: string): boolean {
  return frontIdsKey.split('\n').includes(frontId)
}

/**
 * The pane to go back to on a task's front: its newest pane link whose tab is still open there.
 * Null when none is, and the front itself is what to show.
 */
export function frontPaneTarget(
  tabsByWorktree: Readonly<Record<string, readonly Pick<TerminalTab, 'id'>[]>>,
  frontId: string,
  links: TodoItem['sessions']
): TerminalPaneRevealTarget | null {
  const tabs = tabsByWorktree[frontId] ?? []
  const newestFirst = [...(links ?? [])].sort((a, b) => b.startedAt - a.startedAt)
  for (const link of newestFirst) {
    const pane = parsePaneKey(link.terminalId)
    if (pane && tabs.some((tab) => tab.id === pane.tabId)) {
      return { worktreeId: frontId, tabId: pane.tabId, leafId: pane.leafId, executionHostId: null }
    }
  }
  return null
}
