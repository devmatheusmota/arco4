import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import type {
  WorktreeVisibilityDefaults,
  Repo
} from '../../../../../../shared/repository/repo-types'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { DetectedWorktreeListResult, Worktree } from '../../../../../../shared/worktree/types'
import {
  indexHiddenProjects,
  withoutHiddenFilterRepoIds
} from '../../../../../../shared/project/catalog/hidden-projects'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import type { ImportedWorktreesCardCandidate } from '../../../../../../shared/sidebar-list/row-types'

/** A filter naming only hidden projects selects nothing listed, so notices ignore it as rows do. */
export function getExternalWorktreeNoticeFilterRepoIds(
  filterRepoIds: readonly string[],
  repos: readonly Repo[]
): readonly string[] {
  return filterRepoIds.length === 0
    ? filterRepoIds
    : withoutHiddenFilterRepoIds(filterRepoIds, indexHiddenProjects(repos, LOCAL_EXECUTION_HOST_ID))
}

// Arco 4 lists fronts, not git worktrees: worktrees made outside it stay hidden without a notice.
export function buildImportedWorktreesCardCandidates(_args: {
  repos: readonly Repo[]
  visibleWorktrees?: readonly Worktree[]
  detectedWorktreesByRepo: Readonly<Record<string, DetectedWorktreeListResult | undefined>>
  filterRepoIds?: readonly string[]
  forceVisibleRepoIds?: ReadonlySet<string>
  settings?: Pick<GlobalSettings, 'worktreeVisibilityDefaults'> | null
  visibilityDefaultsByHost?: Partial<Record<ExecutionHostId, WorktreeVisibilityDefaults | null>>
}): Map<string, ImportedWorktreesCardCandidate> {
  return new Map()
}
