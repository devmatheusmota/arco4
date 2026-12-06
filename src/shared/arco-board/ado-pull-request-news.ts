// What changed on a watched Azure DevOps PR since the last read, in words the front's agent reads.
// The first read of a PR only records it: a front hears what came after, never the backlog.
import {
  adoVote,
  type ArcoAdoPullRequestReview,
  type ArcoAdoThread,
  type ArcoAdoVote
} from './ado-pull-request-review'
import { isJsonRecord } from './json-record'

export type AdoPullRequestSnapshot = {
  state: ArcoAdoPullRequestReview['state']
  /** Open thread id -> its newest comment id. */
  threads: Record<string, number>
  /** Reviewer id -> vote. */
  votes: Record<string, ArcoAdoVote>
}

const VOTE_WORDS: Record<ArcoAdoVote, string> = {
  approved: 'aprovou',
  'approved-with-suggestions': 'aprovou com sugestões',
  none: 'tirou o voto',
  'waiting-for-author': 'marcou como esperando o autor',
  rejected: 'rejeitou'
}

export function adoPullRequestSnapshot(review: ArcoAdoPullRequestReview): AdoPullRequestSnapshot {
  return {
    state: review.state,
    threads: Object.fromEntries(review.openThreads.map((t) => [String(t.id), t.lastCommentId])),
    votes: Object.fromEntries(review.reviewers.map((r) => [r.id, r.vote]))
  }
}

function where(thread: ArcoAdoThread): string {
  if (!thread.filePath) {
    return 'na conversa do PR'
  }
  return thread.line === null ? `em ${thread.filePath}` : `em ${thread.filePath}:${thread.line}`
}

/** One line per change someone else made; the token's own comments and votes say nothing. */
export function adoPullRequestNews(
  previous: AdoPullRequestSnapshot | undefined,
  review: ArcoAdoPullRequestReview,
  selfId: string | null
): string[] {
  if (!previous) {
    return []
  }
  const news: string[] = []
  for (const thread of review.openThreads) {
    const seen = previous.threads[String(thread.id)]
    if (thread.lastAuthorId !== null && thread.lastAuthorId === selfId) {
      continue
    }
    if (seen === undefined) {
      news.push(
        `thread nova de ${thread.author} ${where(thread)}: "${thread.text}" (${thread.url})`
      )
    } else if (thread.lastCommentId > seen) {
      news.push(`${thread.lastAuthor} respondeu na thread ${where(thread)} (${thread.url})`)
    }
  }
  for (const reviewer of review.reviewers) {
    const before = previous.votes[reviewer.id] ?? 'none'
    if (reviewer.id !== selfId && reviewer.vote !== before) {
      news.push(`${reviewer.name} ${VOTE_WORDS[reviewer.vote]}`)
    }
  }
  if (review.state !== previous.state && review.state !== 'active') {
    news.push(review.state === 'completed' ? 'o PR foi concluído' : 'o PR foi abandonado')
  }
  return news
}

/** The message a front's agent gets: what changed, what is still open, and the skill that handles it. */
export function adoPullRequestNewsMessage(
  review: ArcoAdoPullRequestReview,
  news: readonly string[],
  workItemId: number | null
): { subject: string; body: string } {
  const label = `PR !${review.ref.id} (${review.ref.repository})`
  const lines = news.map((line) => `- ${line}`)
  const open = review.openThreads.length
  const tail =
    review.state === 'active' && open > 0
      ? `Threads abertas: ${open}. Para tratar, rode /pr-adjust ${workItemId ?? review.ref.id}.`
      : `Threads abertas: ${open}.`
  const warning = review.missingRequiredReviewer
    ? ['Atenção: o PR não tem revisor obrigatório (pessoa).']
    : []
  return {
    subject: `${label}: ${news.length === 1 ? '1 novidade' : `${news.length} novidades`} no Azure DevOps`,
    body: [...lines, '', tail, ...warning, review.url].join('\n')
  }
}

/** A snapshot as `adoPullRequestSnapshot` wrote it to disk; null when it does not read as one. */
export function parseAdoPullRequestSnapshot(raw: unknown): AdoPullRequestSnapshot | null {
  if (!isJsonRecord(raw) || !isJsonRecord(raw.threads) || !isJsonRecord(raw.votes)) {
    return null
  }
  const state = raw.state === 'completed' || raw.state === 'abandoned' ? raw.state : 'active'
  const threads: Record<string, number> = {}
  for (const [id, last] of Object.entries(raw.threads)) {
    if (typeof last === 'number') {
      threads[id] = last
    }
  }
  return {
    state,
    threads,
    votes: Object.fromEntries(Object.entries(raw.votes).map(([id, vote]) => [id, adoVote(vote)]))
  }
}
