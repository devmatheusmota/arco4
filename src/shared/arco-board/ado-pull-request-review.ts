// A front's Azure DevOps pull request past status and CI: who reviews it, how each one voted, and
// which threads are still open. Pure: main reads Azure DevOps, the sidebar and the watcher read this.
import { parseAdoRef } from './ado-ref'
import { isJsonRecord } from './json-record'
import type { TodoItem } from './task-types'

export type ArcoAdoPullRequestRef = { org: string; project: string; repository: string; id: number }

export type ArcoAdoVote =
  | 'approved'
  | 'approved-with-suggestions'
  | 'none'
  | 'waiting-for-author'
  | 'rejected'

export type ArcoAdoReviewer = {
  id: string
  name: string
  vote: ArcoAdoVote
  required: boolean
  /** A team a branch policy added, not a person. */
  group: boolean
}

export type ArcoAdoThread = {
  id: number
  /** Who opened it, with the first comment. */
  author: string
  text: string
  filePath: string | null
  line: number | null
  /** Comments people wrote, the first included; Azure DevOps' own notes do not count. */
  comments: number
  lastCommentId: number
  lastAuthor: string
  lastAuthorId: string | null
  updatedAt: string | null
  url: string
}

export type ArcoAdoPullRequestReview = {
  ref: ArcoAdoPullRequestRef
  title: string | null
  state: 'active' | 'completed' | 'abandoned'
  draft: boolean
  url: string
  authorId: string | null
  reviewers: ArcoAdoReviewer[]
  openThreads: ArcoAdoThread[]
  /** No person is a required reviewer: PRs went out with none, or with the approver optional. */
  missingRequiredReviewer: boolean
}

const OPEN_THREAD_STATUSES = new Set(['active', 'pending'])
const MAX_TEXT = 280

export function adoPullRequestUrl(ref: ArcoAdoPullRequestRef): string {
  const segment = encodeURIComponent
  return `https://dev.azure.com/${segment(ref.org)}/${segment(ref.project)}/_git/${segment(ref.repository)}/pullrequest/${ref.id}`
}

/** The PRs a task lists that name their repository; the newest last, as the board keeps them. */
export function taskPullRequestRefs(task: TodoItem): ArcoAdoPullRequestRef[] {
  const ado = task.adoRef
  if (!ado) {
    return []
  }
  return (ado.prs ?? []).flatMap((pr) =>
    pr.repository
      ? [{ org: ado.org, project: pr.project ?? ado.project, repository: pr.repository, id: pr.id }]
      : []
  )
}

export function adoVote(vote: unknown): ArcoAdoVote {
  if (typeof vote !== 'number') {
    return 'none'
  }
  if (vote >= 10) {
    return 'approved'
  }
  if (vote > 0) {
    return 'approved-with-suggestions'
  }
  if (vote <= -10) {
    return 'rejected'
  }
  return vote < 0 ? 'waiting-for-author' : 'none'
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function identity(value: unknown): { id: string | null; name: string } {
  const record = isJsonRecord(value) ? value : {}
  return {
    id: text(record.id),
    name: text(record.displayName) ?? text(record.uniqueName) ?? '?'
  }
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isJsonRecord) : []
}

function mapReviewer(raw: Record<string, unknown>): ArcoAdoReviewer | null {
  const who = identity(raw)
  if (!who.id || raw.hasDeclined === true) {
    return null
  }
  return {
    id: who.id,
    name: who.name,
    vote: adoVote(raw.vote),
    required: raw.isRequired === true,
    group: raw.isContainer === true
  }
}

function clip(value: string): string {
  const flat = value
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return flat.length > MAX_TEXT ? `${flat.slice(0, MAX_TEXT - 1)}…` : flat
}

function mapThread(raw: Record<string, unknown>, prUrl: string): ArcoAdoThread | null {
  const id = raw.id
  if (typeof id !== 'number' || raw.isDeleted === true) {
    return null
  }
  if (!OPEN_THREAD_STATUSES.has(String(raw.status ?? '').toLowerCase())) {
    return null
  }
  const written = records(raw.comments).filter(
    (comment) =>
      comment.isDeleted !== true &&
      comment.commentType !== 'system' &&
      typeof comment.id === 'number' &&
      text(comment.content) !== null
  )
  const first = written[0]
  const last = written.at(-1)
  const lastCommentId = last?.id
  if (!first || !last || typeof lastCommentId !== 'number') {
    return null
  }
  const context = isJsonRecord(raw.threadContext) ? raw.threadContext : {}
  const start = isJsonRecord(context.rightFileStart)
    ? context.rightFileStart
    : isJsonRecord(context.leftFileStart)
      ? context.leftFileStart
      : {}
  const lastAuthor = identity(last.author)
  return {
    id,
    author: identity(first.author).name,
    text: clip(text(first.content) ?? ''),
    filePath: text(context.filePath),
    line: typeof start.line === 'number' ? start.line : null,
    comments: written.length,
    lastCommentId,
    lastAuthor: lastAuthor.name,
    lastAuthorId: lastAuthor.id,
    updatedAt: text(last.lastUpdatedDate) ?? text(last.publishedDate),
    url: `${prUrl}?discussionId=${id}`
  }
}

function prState(value: unknown): ArcoAdoPullRequestReview['state'] {
  const status = String(value ?? '').toLowerCase()
  return status === 'completed' || status === 'abandoned' ? status : 'active'
}

/** The PR and its threads as Azure DevOps answers them; null when the PR answer is not one. */
export function mapAdoPullRequestReview(
  ref: ArcoAdoPullRequestRef,
  pullRequest: unknown,
  threads: unknown
): ArcoAdoPullRequestReview | null {
  if (!isJsonRecord(pullRequest) || pullRequest.pullRequestId !== ref.id) {
    return null
  }
  const url = adoPullRequestUrl(ref)
  const reviewers = records(pullRequest.reviewers).flatMap((raw) => mapReviewer(raw) ?? [])
  const threadList = isJsonRecord(threads) ? threads.value : threads
  return {
    ref,
    title: text(pullRequest.title),
    state: prState(pullRequest.status),
    draft: pullRequest.isDraft === true,
    url,
    authorId: identity(pullRequest.createdBy).id,
    reviewers,
    openThreads: records(threadList).flatMap((raw) => mapThread(raw, url) ?? []),
    missingRequiredReviewer: !reviewers.some((reviewer) => reviewer.required && !reviewer.group)
  }
}

/** A PR's https://dev.azure.com/<org>/<project>/_git/<repo>/pullrequest/<id> link; null otherwise. */
export function parseAdoPullRequestUrl(url: string): ArcoAdoPullRequestRef | null {
  const ref = /^https?:\/\/dev\.azure\.com\//i.test(url.trim()) ? parseAdoRef(url) : null
  const pr = ref?.prs?.[0]
  return ref && pr?.repository
    ? { org: ref.org, project: pr.project ?? ref.project, repository: pr.repository, id: pr.id }
    : null
}
