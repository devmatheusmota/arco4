import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import type {
  WorktreeVisibilityDefaults,
  Repo
} from '../../../../../../shared/repository/repo-types'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { DetectedWorktreeListResult, Worktree } from '../../../../../../shared/worktree/types'
import type { NewExternalWorktreesInboxCandidate } from '../../../../../../shared/sidebar-list/row-types'

// Arco 4 lists fronts, not git worktrees: a worktree a skill makes outside it never asks to be shown.
export function buildNewExternalWorktreesInboxCandidates(_args: {
  repos: readonly Repo[]
  visibleWorktrees?: readonly Worktree[]
  detectedWorktreesByRepo: Readonly<Record<string, DetectedWorktreeListResult | undefined>>
  filterRepoIds?: readonly string[]
  settings?: Pick<GlobalSettings, 'worktreeVisibilityDefaults'> | null
  visibilityDefaultsByHost?: Partial<Record<ExecutionHostId, WorktreeVisibilityDefaults | null>>
}): Map<string, NewExternalWorktreesInboxCandidate> {
  return new Map()
}
