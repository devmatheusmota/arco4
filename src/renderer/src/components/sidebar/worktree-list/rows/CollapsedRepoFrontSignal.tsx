import React from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import StatusIndicator from '../../workspace-card/surface/StatusIndicator'
import { overlayNewCardUnreadStatus } from '../../workspace-card/surface/WorktreeCardStatusSlot'
import { selectCollapsedRepoFrontSummary } from './collapsed-repo-front-summary'

const NO_FRONTS: readonly string[] = []

/** A folded repo row's account of its fronts: the cards' status glyph, their unread dot, and how many are open. */
export function CollapsedRepoFrontSignal({
  row,
  shown
}: {
  row: { worktreeIds?: readonly string[] }
  /** Only a folded repo row shows it; the header decides, so it keeps one line. */
  shown: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const worktreeIds = shown ? (row.worktreeIds ?? NO_FRONTS) : NO_FRONTS
  const { openCount, status, unread } = useAppStore(
    useShallow((state) => selectCollapsedRepoFrontSummary(state, worktreeIds))
  )
  if (status === null) {
    return null
  }
  const statusLabel = getWorktreeStatusLabel(status)
  const announcement = [
    t('arcoBoard.collapsedRepoOpenFronts', 'Open fronts: {{count}}', { count: openCount }),
    unread
      ? t('workspace.activity.unreadLabel', '{{status}} · Unread', { status: statusLabel })
      : statusLabel
  ].join(' · ')
  return (
    <span
      data-collapsed-repo-front-signal=""
      className="flex shrink-0 items-center gap-1 text-2xs leading-none tabular-nums text-muted-foreground"
    >
      {overlayNewCardUnreadStatus(
        <StatusIndicator status={status} showTooltip={false} aria-hidden="true" />,
        unread,
        'size-4'
      )}
      <span aria-hidden="true">{openCount}</span>
      <span className="sr-only">{announcement}</span>
    </span>
  )
}
