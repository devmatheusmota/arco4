import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store/index'
import type { AppState } from '@/store/types'
import type { RepoOfWorktree } from '../../../../../../shared/sidebar-list/row-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { isDefaultBranchWorkspace } from '../../../../../../shared/worktree/visibility/workspace-kinds'

type AgentStatusProjection = AppState['agentStatusByPaneKey']['projection']

const ID_SEPARATOR = '\n'

/** A project's main checkout with an open agent session keeps its own row, so the session is listed. */
export function keepsMainWithSessionListed(
  projection: AgentStatusProjection
): (worktree: Worktree) => boolean {
  return (worktree) => projection.keys(worktree.id).length > 0
}

/** Live form for the mounted list: re-plans only when a main gains its first or loses its last session. */
export function useKeepsMainWithSessionListed(
  worktrees: readonly Worktree[],
  repoOf: RepoOfWorktree
): (worktree: Worktree) => boolean {
  const projection = useAppStore((s) => s.agentStatusByPaneKey.projection)
  const mainIdsKey = useMemo(
    () =>
      worktrees
        .filter((worktree) => isDefaultBranchWorkspace(worktree, repoOf(worktree)))
        .map((worktree) => worktree.id)
        .join(ID_SEPARATOR),
    [worktrees, repoOf]
  )
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!mainIdsKey) {
        return () => {}
      }
      const stops = mainIdsKey
        .split(ID_SEPARATOR)
        .map((id) => projection.subscribe(`keys\0${id}`, listener))
      return () => {
        for (const stop of stops) {
          stop()
        }
      }
    },
    [projection, mainIdsKey]
  )
  const readListedKey = useCallback(
    () =>
      mainIdsKey
        ? mainIdsKey
            .split(ID_SEPARATOR)
            .filter((id) => projection.keys(id).length > 0)
            .join(ID_SEPARATOR)
        : '',
    [projection, mainIdsKey]
  )
  const listedKey = useSyncExternalStore(subscribe, readListedKey, readListedKey)
  return useMemo(() => {
    const listed = new Set(listedKey ? listedKey.split(ID_SEPARATOR) : [])
    return (worktree: Worktree) => listed.has(worktree.id)
  }, [listedKey])
}
