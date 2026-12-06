// `orca automations watch-pr <Azure DevOps PR link>`: a one-shot wait the board's PR watch keeps for
// the pane that asked. The first news since it was made, or its deadline, reaches that pane once.
import { adoPullRequestUrl, type ArcoAdoPullRequestRef } from './ado-pull-request-review'
import { parseAdoPullRequestSnapshot, type AdoPullRequestSnapshot } from './ado-pull-request-news'
import { isJsonRecord } from './json-record'

export type AdoPrPaneWatch = {
  id: string
  ref: ArcoAdoPullRequestRef
  worktreeId: string
  paneKey: string
  createdAt: number
  until: number
  prompt: string | null
  /** The PR as it stood when the wait was made: news is what came after. */
  baseline: AdoPullRequestSnapshot
}

export const ADO_PR_PANE_WATCH_LIMITS = { perPane: 10, total: 40, prompt: 4000 } as const

function refOf(raw: unknown): ArcoAdoPullRequestRef | null {
  if (!isJsonRecord(raw)) {
    return null
  }
  const { org, project, repository, id } = raw
  return typeof org === 'string' &&
    typeof project === 'string' &&
    typeof repository === 'string' &&
    typeof id === 'number' &&
    Number.isSafeInteger(id) &&
    id > 0
    ? { org, project, repository, id }
    : null
}

export function parseAdoPrPaneWatch(raw: unknown): AdoPrPaneWatch | null {
  if (!isJsonRecord(raw)) {
    return null
  }
  const ref = refOf(raw.ref)
  const baseline = parseAdoPullRequestSnapshot(raw.baseline)
  const { id, worktreeId, paneKey, createdAt, until } = raw
  if (
    !ref ||
    !baseline ||
    typeof id !== 'string' ||
    typeof worktreeId !== 'string' ||
    typeof paneKey !== 'string' ||
    typeof createdAt !== 'number' ||
    typeof until !== 'number'
  ) {
    return null
  }
  const prompt = typeof raw.prompt === 'string' && raw.prompt.trim() ? raw.prompt : null
  return { id, ref, worktreeId, paneKey, createdAt, until, prompt, baseline }
}

const label = (ref: ArcoAdoPullRequestRef) => `PR !${ref.id} (${ref.repository})`

/** What the pane hears when nothing came before the deadline. */
export function adoPrPaneWatchDeadlineMessage(watch: AdoPrPaneWatch): {
  subject: string
  body: string
} {
  return {
    subject: `${label(watch.ref)}: o prazo do watch-pr chegou`,
    body: [
      `Nenhuma novidade no ${label(watch.ref)} até o prazo. Leia o PR de novo antes de agir: ${adoPullRequestUrl(watch.ref)}`,
      watch.prompt ? `\n${watch.prompt}` : ''
    ].join('')
  }
}

/** The news message the board writes for a front, with the asking pane's own prompt after it. */
export function withAdoPrPaneWatchPrompt(
  message: { subject: string; body: string },
  watch: AdoPrPaneWatch
): { subject: string; body: string } {
  return watch.prompt ? { ...message, body: `${message.body}\n\n${watch.prompt}` } : message
}
