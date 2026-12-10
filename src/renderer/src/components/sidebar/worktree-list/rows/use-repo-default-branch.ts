import { useEffect, useSyncExternalStore } from 'react'
import { getRuntimeRepoBaseRefDefault } from '@/runtime/source-control/references/runtime-repo-client'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../../shared/repository/repo-types'

const RETRY_AFTER_FAILURE_MS = 60_000

// Headers remount on every scroll, so one read per project and host serves the session.
const branchByRepoKey = new Map<string, string | null>()
const failedAtByRepoKey = new Map<string, number>()
const pendingRepoKeys = new Set<string>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The branch a default base ref names: `origin/main` and `refs/heads/main` are both `main`. */
export function getBranchNameFromBaseRef(ref: string): string {
  if (ref.startsWith('refs/heads/')) {
    return ref.slice('refs/heads/'.length)
  }
  // A bare ref with a slash is remote-qualified; the resolver qualifies local branches as refs/heads/.
  const slash = ref.indexOf('/')
  return slash === -1 ? ref : ref.slice(slash + 1)
}

function requestDefaultBranch(repo: Repo, repoKey: string): void {
  const failedAt = failedAtByRepoKey.get(repoKey)
  if (
    branchByRepoKey.has(repoKey) ||
    pendingRepoKeys.has(repoKey) ||
    (failedAt !== undefined && Date.now() - failedAt < RETRY_AFTER_FAILURE_MS)
  ) {
    return
  }
  pendingRepoKeys.add(repoKey)
  getRuntimeRepoBaseRefDefault(getRepoExecutionHostId(repo), repo.id)
    .then((result) => {
      branchByRepoKey.set(
        repoKey,
        result.defaultBaseRef ? getBranchNameFromBaseRef(result.defaultBaseRef) : null
      )
      failedAtByRepoKey.delete(repoKey)
      for (const listener of listeners) {
        listener()
      }
    })
    .catch(() => {
      failedAtByRepoKey.set(repoKey, Date.now())
    })
    .finally(() => {
      pendingRepoKeys.delete(repoKey)
    })
}

/** The repo's default branch name; undefined while unknown, null when the repo has none. */
export function useRepoDefaultBranch(repo: Repo | undefined): string | null | undefined {
  const repoKey = repo ? `${getRepoExecutionHostId(repo)}|${repo.id}` : null
  const branch = useSyncExternalStore(subscribe, () =>
    repoKey === null ? undefined : branchByRepoKey.get(repoKey)
  )
  useEffect(() => {
    if (repo && repoKey !== null) {
      requestDefaultBranch(repo, repoKey)
    }
  }, [repo, repoKey])
  return branch
}
