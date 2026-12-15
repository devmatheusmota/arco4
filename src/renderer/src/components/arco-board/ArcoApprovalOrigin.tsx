import { ArrowUpRight } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { revealTerminalPane } from '@/lib/workspace/activation/reveal-terminal-pane'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import { useAppStore } from '@/store/index'
import { useLiveTerminalTabTitle } from '@/store/keyed-subscriptions/use-keyed-store-hooks'
import { getFallbackTabTitle } from '@/store/terminals/tabs/presentation/terminal-tab-title-stage'
import type { ArcoApprovalRequest } from '../../../../shared/arco-board/approval-types'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'

function folderOf(worktreeId: string): string {
  const path = worktreeId.includes('::') ? worktreeId.slice(worktreeId.indexOf('::') + 2) : ''
  return path.split(/[\\/]/).findLast((part) => part.length > 0) ?? worktreeId.slice(0, 8)
}

/** The pane that asked is gone (its worktree, or its tab): nobody is left to act on an answer. */
export function useApprovalFrontGone(front: ArcoApprovalRequest['front']): boolean {
  const tabId = front.paneKey ? (parsePaneKey(front.paneKey)?.tabId ?? null) : null
  return useAppStore((s) => {
    if (!findWorktreeById(s, front.worktreeId)) {
      return true
    }
    return tabId !== null && !s.tabsByWorktree[front.worktreeId]?.some((tab) => tab.id === tabId)
  })
}

/** The front that asked, named even when it has no task; a click goes to its pane. */
export function ArcoApprovalOrigin({
  front
}: {
  front: ArcoApprovalRequest['front']
}): React.JSX.Element {
  const t = useTranslate()
  const pane = front.paneKey ? parsePaneKey(front.paneKey) : null
  const place = useAppStore((s) => {
    const worktree = findWorktreeById(s, front.worktreeId)
    if (!worktree) {
      return null
    }
    const repo = s.repos.find((entry) => entry.id === worktree.repoId)
    return repo ? `${repo.displayName} › ${worktree.displayName}` : worktree.displayName
  })
  const tab = useAppStore((s) =>
    pane
      ? (s.tabsByWorktree[front.worktreeId]?.find((entry) => entry.id === pane.tabId) ?? null)
      : null
  )
  const tabTitle = useLiveTerminalTabTitle(tab?.id, tab ? getFallbackTabTitle(tab) : '')
  const label = [place ?? folderOf(front.worktreeId), tab ? tabTitle : null]
    .filter(Boolean)
    .join(' · ')
  const go = () => {
    if (pane && tab) {
      revealTerminalPane({
        worktreeId: front.worktreeId,
        tabId: pane.tabId,
        leafId: pane.leafId,
        executionHostId: null
      })
    } else {
      activateAndRevealWorktree(front.worktreeId)
    }
  }
  return (
    <button
      type="button"
      disabled={!place}
      onClick={go}
      title={t('arcoBoard.approvalGoToFront', 'Go to the session that asked')}
      className="flex min-w-0 items-center gap-1 self-start rounded-sm text-left text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
    >
      <span className="truncate">
        {t('arcoBoard.approvalFrom', 'From {{front}}', { front: label })}
      </span>
      {place ? <ArrowUpRight className="size-3 shrink-0" /> : null}
    </button>
  )
}
