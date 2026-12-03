import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { useFrontBoardTask } from '@/components/arco-board/use-arco-board-snapshot'
import {
  deriveWorktreeCardPrDisplay,
  getWorktreeReviewCacheKeys
} from '@/components/sidebar/workspace-card/review/worktree-card-pr-derivation'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { frontWorkItemRef, selectFrontContext, type FrontContext } from './front-context-selection'
import { useAdoWorkItem } from './use-ado-work-item'

/** The same task and PR the front's card shows, read from the same cache entries, plus the
 *  task's Azure DevOps work item. */
export function useFrontContext(worktree: Worktree, repo: Repo | undefined): FrontContext | null {
  const t = useTranslate()
  // The keys read module state too, so they are taken inside the subscription, not memoized.
  const [hostedReviewEntry, prCacheEntry] = useAppStore(
    useShallow((s) => {
      const keys = getWorktreeReviewCacheKeys(worktree, repo, s.settings)
      return [
        keys.hostedReviewCacheKey ? s.hostedReviewCache[keys.hostedReviewCacheKey] : undefined,
        keys.prCacheKey ? s.prCache?.[keys.prCacheKey] : undefined
      ] as const
    })
  )
  const task = useFrontBoardTask(worktree.id)
  const workItemRef = frontWorkItemRef(task)
  const workItemRead = useAdoWorkItem(
    workItemRef?.org ?? null,
    workItemRef?.project ?? null,
    workItemRef?.id ?? null
  )
  return useMemo(
    () =>
      selectFrontContext(
        task,
        deriveWorktreeCardPrDisplay(worktree, hostedReviewEntry, prCacheEntry, t).prDisplay,
        workItemRead
      ),
    [task, worktree, hostedReviewEntry, prCacheEntry, t, workItemRead]
  )
}
