import type { FrontTie } from '../../../../shared/arco-board/front-identity'
import type { TerminalPaneRevealTarget } from '../../../../shared/workspace-layout/terminal-surfaces/terminal-pane-reveal'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import type { Worktree } from '../../../../shared/worktree/types'

type OpenTabs = Readonly<Record<string, readonly Pick<TerminalTab, 'id'>[]>>

const tabEntry = (worktreeId: string, tabId: string): string => `${worktreeId}\t${tabId}`

/**
 * The fronts open now, as one stable string: each worktree, except a project's own folder, whose
 * fronts are its terminal tabs.
 */
export function openFrontIdsKey(
  worktreesByRepo: Readonly<
    Record<string, readonly Pick<Worktree, 'id' | 'isArchived' | 'isMainWorktree'>[]>
  >,
  tabsByWorktree: OpenTabs
): string {
  const ids: string[] = []
  for (const worktrees of Object.values(worktreesByRepo)) {
    for (const worktree of worktrees) {
      if (worktree.isArchived) {
        continue
      }
      if (!worktree.isMainWorktree) {
        ids.push(worktree.id)
        continue
      }
      for (const tab of tabsByWorktree[worktree.id] ?? []) {
        ids.push(tabEntry(worktree.id, tab.id))
      }
    }
  }
  return ids.sort().join('\n')
}

export function isFrontOpen(frontIdsKey: string, front: FrontTie): boolean {
  return frontIdsKey.split('\n').includes(front.tabId ? tabEntry(front.id, front.tabId) : front.id)
}

/**
 * The pane to go back to on a task's front: its newest pane link whose tab is still open there, in
 * the front's own tab when the front is one. Null when none is, and the worktree is what to show.
 */
export function frontPaneTarget(
  tabsByWorktree: OpenTabs,
  front: FrontTie,
  links: TodoItem['sessions']
): TerminalPaneRevealTarget | null {
  const tabs = tabsByWorktree[front.id] ?? []
  const newestFirst = [...(links ?? [])].sort((a, b) => b.startedAt - a.startedAt)
  for (const link of newestFirst) {
    const pane = parsePaneKey(link.terminalId)
    if (
      pane &&
      (!front.tabId || pane.tabId === front.tabId) &&
      tabs.some((tab) => tab.id === pane.tabId)
    ) {
      return { worktreeId: front.id, tabId: pane.tabId, leafId: pane.leafId, executionHostId: null }
    }
  }
  return null
}
