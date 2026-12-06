import { arcoAdoLinks } from '@/components/arco-board/arco-board-ado-links'
import { withBoardTaskReviewUrl } from '@/components/sidebar/workspace-card/review/board-task-review-url'
import type { WorktreeCardPrDisplay } from '@/components/sidebar/workspace-card/review/worktree-card-pr-display'
import type { ArcoAdoPullRequestRef } from '../../../../../shared/arco-board/ado-pull-request-review'
import { parseAdoRef } from '../../../../../shared/arco-board/ado-ref'
import type {
  ArcoAdoWorkItem,
  ArcoAdoWorkItemRef
} from '../../../../../shared/arco-board/arco-board-ipc-types'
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
  /** Azure DevOps only, once its org, project and repository are known: reviewers and threads. */
  adoRef: ArcoAdoPullRequestRef | null
}

export type FrontWorkItem = {
  id: number
  url: string | null
  /** The board stores only the id; these come from Azure DevOps, null until read. */
  type: string | null
  title: string | null
  state: string | null
}

export type FrontContext = {
  task: TodoItem | null
  workItem: FrontWorkItem | null
  pullRequest: FrontPullRequest | null
}

/** The work item the task's `--ado` names; the board keeps one per task, a newer one replaces it. */
export function frontWorkItemRef(task: TodoItem | null): ArcoAdoWorkItemRef | null {
  const ref = task?.adoRef
  return ref && ref.workItemId > 0
    ? { org: ref.org, project: ref.project, id: ref.workItemId }
    : null
}

function fromWorkItem(task: TodoItem | null, read: ArcoAdoWorkItem | null): FrontWorkItem | null {
  const ref = frontWorkItemRef(task)
  if (!ref) {
    return null
  }
  const link = arcoAdoLinks(task?.adoRef).find((entry) => entry.key === `wi:${ref.id}`)
  const known = read?.id === ref.id ? read : null
  return {
    id: ref.id,
    url: link?.url ?? null,
    type: known?.type ?? null,
    title: known?.title ?? null,
    state: known?.state ?? null
  }
}

function adoRepository(task: TodoItem | null, number: number, url: string | null): string | null {
  const fromTask = task?.adoRef?.prs?.find((pr) => pr.id === number)?.repository
  return fromTask ?? (url ? (parseAdoRef(url)?.prs?.[0]?.repository ?? null) : null)
}

/** The task's org and project, else the PR link's; a PR read needs all three names. */
function adoPullRequestRef(
  task: TodoItem | null,
  number: number,
  repository: string | null,
  url: string | null
): ArcoAdoPullRequestRef | null {
  const fromUrl = url ? parseAdoRef(url) : null
  const listed = task?.adoRef?.prs?.find((pr) => pr.id === number)
  const org = task?.adoRef?.org ?? fromUrl?.org
  const project = listed?.project ?? task?.adoRef?.project ?? fromUrl?.project
  return org && project && repository ? { org, project, repository, id: number } : null
}

function fromReview(review: WorktreeCardPrDisplay, task: TodoItem | null): FrontPullRequest | null {
  if (review.provider === 'unsupported') {
    return null
  }
  const url = review.url || null
  const repository =
    review.provider === 'azure-devops' ? adoRepository(task, review.number, url) : null
  return {
    provider: review.provider,
    number: review.number,
    repository,
    adoRef: repository ? adoPullRequestRef(task, review.number, repository, url) : null,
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
    adoRef: adoPullRequestRef(task, pr.id, pr.repository ?? null, link?.url ?? null),
    url: link?.url ?? null,
    state: null,
    title: null
  }
}

/** The task, work item and PR the active front shows in the right sidebar; null when it has none. */
export function selectFrontContext(
  task: TodoItem | null,
  review: WorktreeCardPrDisplay | null,
  workItemRead: ArcoAdoWorkItem | null = null
): FrontContext | null {
  const display = withBoardTaskReviewUrl(review, task)
  const pullRequest = (display ? fromReview(display, task) : null) ?? fromTask(task)
  return task || pullRequest
    ? { task, workItem: fromWorkItem(task, workItemRead), pullRequest }
    : null
}

/** `PR !4521` on Azure DevOps and GitLab (MR), `PR #12` elsewhere. */
export function frontPullRequestLabel(pullRequest: FrontPullRequest): string {
  const noun = pullRequest.provider === 'gitlab' ? 'MR' : 'PR'
  const marker =
    pullRequest.provider === 'azure-devops' || pullRequest.provider === 'gitlab' ? '!' : '#'
  return `${noun} ${marker}${pullRequest.number}`
}
