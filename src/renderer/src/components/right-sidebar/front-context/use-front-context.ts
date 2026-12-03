import { useMemo } from 'react'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { useFrontBoardTask } from '@/components/arco-board/use-arco-board-snapshot'
import {
  deriveWorktreeCardPrDisplay,
  getWorktreeReviewCacheKeys
} from '@/components/sidebar/workspace-card/review/worktree-card-pr-derivation'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { selectFrontContext, type FrontContext } from './front-context-selection'

/** The same task and PR the front's card shows, read from the same cache entries. */
export function useFrontContext(worktree: Worktree, repo: Repo | undefined): FrontContext | null {
  const t = useTranslate()
  const settings = useAppStore((s) => s.settings)
  const { hostedReviewCacheKey, prCacheKey } = getWorktreeReviewCacheKeys(worktree, repo, settings)
  const hostedReviewEntry = useAppStore((s) =>
    hostedReviewCacheKey ? s.hostedReviewCache[hostedReviewCacheKey] : undefined
  )
  const prCacheEntry = useAppStore((s) => (prCacheKey ? s.prCache?.[prCacheKey] : undefined))
  const task = useFrontBoardTask(worktree.id)
  return useMemo(
    () =>
      selectFrontContext(
        task,
        deriveWorktreeCardPrDisplay(worktree, hostedReviewEntry, prCacheEntry, t).prDisplay
      ),
    [task, worktree, hostedReviewEntry, prCacheEntry, t]
  )
}
