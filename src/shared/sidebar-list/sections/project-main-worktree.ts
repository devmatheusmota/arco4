import {
  getRepoExecutionHostIdOrDefault,
  getWorktreeExecutionHostId,
  type ExecutionHostId
} from '../../execution-host/execution-host'
import { isDefaultBranchWorkspace } from '../../worktree/visibility/workspace-kinds'
import type { Worktree } from '../../worktree/types'
import { getWorktreeHostIdentity } from '../../worktree/host-qualified-identity'
import type {
  OccurrenceSectionPath,
  WorktreeOccurrencePlan
} from '../lineage/worktree-occurrence-plan'
import type { RepoOfWorktree } from '../row-types'
import type { WorktreeGroupEntry } from './worktree-group-entry'

/** The project's main checkout its header stands for: one main, every row on that main's host. */
export function getFusableProjectMainWorktree(
  group: WorktreeGroupEntry,
  repoOf: RepoOfWorktree,
  defaultHostId: ExecutionHostId
): Worktree | undefined {
  let main: Worktree | undefined
  for (const worktree of group.items) {
    if (!isDefaultBranchWorkspace(worktree, repoOf(worktree))) {
      continue
    }
    if (main) {
      return undefined
    }
    main = worktree
  }
  if (!main) {
    return undefined
  }
  const mainHostId = getWorktreeExecutionHostId(main, repoOf(main), defaultHostId)
  if (group.repo && getRepoExecutionHostIdOrDefault(group.repo, defaultHostId) !== mainHostId) {
    return undefined
  }
  for (const worktree of group.items) {
    if (getWorktreeExecutionHostId(worktree, repoOf(worktree), defaultHostId) !== mainHostId) {
      return undefined
    }
  }
  return main
}

/** Records where each fused main's header sits, so a reveal of the main opens only that path. */
export function withHeaderRowPaths<
  Plan extends WorktreeOccurrencePlan<Worktree> & {
    sections: readonly { group: WorktreeGroupEntry; revealPath?: OccurrenceSectionPath }[]
  }
>(plan: Plan): Plan {
  let headerRowPathByIdentity: Map<string, OccurrenceSectionPath | undefined> | undefined
  for (const section of plan.sections) {
    const main = section.group.mainWorktree
    if (main) {
      headerRowPathByIdentity ??= new Map()
      headerRowPathByIdentity.set(getWorktreeHostIdentity(main), section.revealPath?.parent)
    }
  }
  return headerRowPathByIdentity ? { ...plan, headerRowPathByIdentity } : plan
}
