import type { AppState } from '@/store/types'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import type { WorktreeStatus } from '../../../../../../shared/worktree/row-display/worktree-status-rollup'
import { selectWorktreeActivityStatus } from '../../workspace-card/activity/use-worktree-activity-status'
import {
  isLaneUrgentStatus,
  laneStatusWithLineage
} from '../../workspace-card/surface/worktree-card-lineage-lane-status'

export type CollapsedRepoFrontSummary = {
  openCount: number
  /** The status the folded row shows: the lane's loudest, else done over a bare open terminal. */
  status: WorktreeStatus | null
  unread: boolean
}

/** What a folded repo row says about the fronts it hides; inactive workspaces are not open fronts. */
export function summarizeCollapsedRepoFronts(
  fronts: Iterable<{ status: WorktreeStatus; isUnread: boolean }>
): CollapsedRepoFrontSummary {
  let openCount = 0
  let loudest: WorktreeStatus | null = null
  let sawDone = false
  let unread = false
  for (const front of fronts) {
    if (front.status === 'inactive') {
      continue
    }
    openCount++
    unread ||= front.isUnread
    if (isLaneUrgentStatus(front.status)) {
      loudest = loudest === null ? front.status : laneStatusWithLineage(loudest, front.status)
    } else if (front.status === 'done') {
      sawDone = true
    }
  }
  return {
    openCount,
    status: openCount === 0 ? null : (loudest ?? (sawDone ? 'done' : 'active')),
    unread
  }
}

export function selectCollapsedRepoFrontSummary(
  state: AppState,
  worktreeIds: readonly string[]
): CollapsedRepoFrontSummary {
  return summarizeCollapsedRepoFronts(
    worktreeIds.map((id) => ({
      status: selectWorktreeActivityStatus(state, id),
      isUnread: findWorktreeById(state, id)?.isUnread ?? false
    }))
  )
}
