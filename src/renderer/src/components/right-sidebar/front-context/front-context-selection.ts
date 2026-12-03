import { arcoAdoLinks } from '@/components/arco-board/arco-board-ado-links'
import { withBoardTaskReviewUrl } from '@/components/sidebar/workspace-card/review/board-task-review-url'
import type { WorktreeCardPrDisplay } from '@/components/sidebar/workspace-card/review/worktree-card-pr-display'
import { parseAdoRef } from '../../../../../shared/arco-board/ado-ref'
import type { TodoItem } from '../../../../../shared/arco-board/task-types'
import type {
  HostedReviewProvider,
  HostedReviewState
} from '../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type {
  CheckStatus,
  ProviderCheckSummary
} from '../../../../../shared/github/pull-requests/pull-request-types'

export type FrontPullRequest = {
  provider: Exclude<HostedReviewProvider, 'unsupported'>
  number: number
  repository: string | null
  url: string | null
  /** Null until the app has read the PR from its provider. */
  state: HostedReviewState | null
  title: string | null
  status?: CheckStatus
  checksSummary?: ProviderCheckSummary
}

export type FrontContext = {
  task: TodoItem | null
  pullRequest: FrontPullRequest | null
}

function adoRepository(task: TodoItem | null, number: number, url: string | null): string | null {
  const fromTask = task?.adoRef?.prs?.find((pr) => pr.id === number)?.repository
  return fromTask ?? (url ? (parseAdoRef(url)?.prs?.[0]?.repository ?? null) : null)
}

function fromReview(review: WorktreeCardPrDisplay, task: TodoItem | null): FrontPullRequest | null {
  if (review.provider === 'unsupported') {
    return null
  }
  const url = review.url || null
  return {
    provider: review.provider,
    number: review.number,
    repository: review.provider === 'azure-devops' ? adoRepository(task, review.number, url) : null,
    url,
    state: review.state ?? null,
    // Without a state the title is a "Loading PR..." placeholder, not the PR's own.
    title: review.state ? review.title : null,
    ...(review.status ? { status: review.status } : {}),
    ...(review.checksSummary ? { checksSummary: review.checksSummary } : {})
  }
}

/** A front whose worktree links no PR yet still shows the newest one its task lists. */
function fromTask(task: TodoItem | null): FrontPullRequest | null {
  const pr = task?.adoRef?.prs?.at(-1)
  if (!task || !pr) {
    return null
  }
  const link = arcoAdoLinks(task.adoRef).find((entry) => entry.key === `pr:${pr.id}`)
  return {
    provider: 'azure-devops',
    number: pr.id,
    repository: pr.repository ?? null,
    url: link?.url ?? null,
    state: null,
    title: null
  }
}

/** The task and PR the active front shows in the right sidebar; null when it has neither. */
export function selectFrontContext(
  task: TodoItem | null,
  review: WorktreeCardPrDisplay | null
): FrontContext | null {
  const display = withBoardTaskReviewUrl(review, task)
  const pullRequest = (display ? fromReview(display, task) : null) ?? fromTask(task)
  return task || pullRequest ? { task, pullRequest } : null
}

/** `PR !4521` on Azure DevOps and GitLab (MR), `PR #12` elsewhere. */
export function frontPullRequestLabel(pullRequest: FrontPullRequest): string {
  const noun = pullRequest.provider === 'gitlab' ? 'MR' : 'PR'
  const marker =
    pullRequest.provider === 'azure-devops' || pullRequest.provider === 'gitlab' ? '!' : '#'
  return `${noun} ${marker}${pullRequest.number}`
}
