import React from 'react'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { FrontContextFooter } from './FrontContextFooter'

/** The active front's task, PR and requests, under the file explorer. */
export function ActiveFrontContextFooter(): React.JSX.Element | null {
  const worktree = useActiveWorktree()
  const repo = useRepoById(worktree?.repoId ?? null)
  return worktree ? <FrontContextFooter worktree={worktree} repo={repo ?? undefined} /> : null
}
