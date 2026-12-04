import type { AppState } from '../../../types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { isWorktreeOffReviewBranch } from '../../../../../../shared/github/pull-requests/refresh/linked-pr-staleness'
import {
  captureLinkedReviewClearScope,
  clearLinkedReview
} from '../../../github/pull-requests/linked-review-clear'

function isLinkedAzureDevOpsReview(review: unknown, number: number): review is HostedReviewInfo {
  return (
    typeof review === 'object' &&
    review !== null &&
    'provider' in review &&
    review.provider === 'azure-devops' &&
    'number' in review &&
    review.number === number
  )
}

/**
 * Arms, before a review read, the clear of a worktree's Azure DevOps link; the returned check drops
 * the link when the review read belongs to another branch. The branch-switch clear only knows links
 * it saw on the old branch, and an app restart forgets them.
 */
export function armStaleAzureDevOpsLinkClear(
  state: AppState,
  getState: () => AppState,
  target: {
    worktree: Worktree
    repo: Repo
    candidate: { branch: string; currentHeadOid?: string | null }
  }
): (review: unknown) => void {
  const { worktree, repo, candidate } = target
  const { branch } = candidate
  const requestHeadOid = candidate.currentHeadOid ?? null
  const linkedPRNumber = worktree.linkedAzureDevOpsPR
  const scope =
    linkedPRNumber != null ? captureLinkedReviewClearScope(state, worktree.id, repo) : undefined
  return (review) => {
    if (
      linkedPRNumber == null ||
      !scope ||
      !isLinkedAzureDevOpsReview(review, linkedPRNumber) ||
      !isWorktreeOffReviewBranch({
        headRefName: review.headRefName,
        headSha: review.headSha,
        branch,
        requestHeadOid,
        pushTargetBranch: worktree.pushTarget?.branchName ?? null
      })
    ) {
      return
    }
    clearLinkedReview(
      getState,
      scope,
      { linkedPRNumber, branch, requestHeadOid, linkKey: 'linkedAzureDevOpsPR' },
      'branch-mismatch'
    )
  }
}
