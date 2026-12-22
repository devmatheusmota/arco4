import { ArrowUpRight } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { revealTerminalPane } from '@/lib/workspace/activation/reveal-terminal-pane'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { useWorktreeById } from '@/store/workspaces/selection/use-selected-worktree'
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
  const known = useWorktreeById(front.worktreeId) !== null
  const tabGone = useAppStoreEntry(
    'tabsByWorktree',
    front.worktreeId,
    (tabs) => tabId !== null && !tabs?.some((tab) => tab.id === tabId)
  )
  return !known || tabGone
}

/** The front that asked, named even when it has no task; a click goes to its pane. */
export function ArcoApprovalOrigin({
  front
}: {
  front: ArcoApprovalRequest['front']
}): React.JSX.Element {
  const t = useTranslate()
  const pane = front.paneKey ? parsePaneKey(front.paneKey) : null
  const worktree = useWorktreeById(front.worktreeId)
  const repo = useRepoById(worktree?.repoId ?? null)
  const place =
    worktree && (repo ? `${repo.displayName} › ${worktree.displayName}` : worktree.displayName)
  const tab = useAppStoreEntry('tabsByWorktree', pane ? front.worktreeId : null, (tabs) =>
    tabs?.find((entry) => entry.id === pane?.tabId)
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
