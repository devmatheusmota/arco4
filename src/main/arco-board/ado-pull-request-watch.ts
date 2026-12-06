// Azure DevOps has no event Orca hears, so the board polls the PRs of tasks an open front holds and
// tells that front's agent, through its Orca mailbox, what others did since the last read.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  taskPullRequestRefs,
  type ArcoAdoPullRequestRef,
  type ArcoAdoPullRequestReview
} from '../../shared/arco-board/ado-pull-request-review'
import {
  adoPullRequestNews,
  adoPullRequestNewsMessage,
  adoPullRequestSnapshot,
  parseAdoPullRequestSnapshot,
  type AdoPullRequestSnapshot
} from '../../shared/arco-board/ado-pull-request-news'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import type { TodoItem, TodoSessionOwner } from '../../shared/arco-board/task-types'
import type { ArcoBoard } from './arco-board'
import { readAdoPullRequestReview, readAdoSelfId } from './ado-pull-request-review-read'
import { frontAgentTerminal, readBoardFronts, readFrontTerminals } from './board-fronts'
import { pollPaneWatches } from './ado-pr-pane-watch-poll'
import { linkFrontPullRequests, tasksAwaitingPullRequest } from './front-pr-autolink'
import { orcaRuntimeCall, type OrcaRuntimeCall } from './orca-runtime-call'

const POLL_MS = 3 * 60_000
const FIRST_POLL_MS = 30_000
/** Azure DevOps down or the token refused: each failed round doubles the wait, up to this. */
const MAX_BACKOFF_MS = 30 * 60_000
const SNAPSHOT_FILE = 'ado-pr-watch.json'
/** The sidebar's own read reuses a watch read this fresh. */
const FRESH_MS = 60_000
/** How often a front's branch is looked up for a PR its task does not list yet. */
const AUTOLINK_MS = 5 * 60_000

export type AdoPullRequestWatch = {
  /** The newest read, or a fresh one when the cached read is older than a minute. */
  read(ref: ArcoAdoPullRequestRef): Promise<ArcoAdoPullRequestReview | null>
  stop(): void
}

type Watched = { task: TodoItem; ref: ArcoAdoPullRequestRef; owner: TodoSessionOwner }

const refKey = (ref: ArcoAdoPullRequestRef) =>
  `${ref.org}/${ref.project}/${ref.repository}!${ref.id}`.toLowerCase()

function watchedPullRequests(todos: readonly TodoItem[]): Watched[] {
  return todos.flatMap((task) => {
    const owner = task.session
    return !task.completed && owner?.id
      ? taskPullRequestRefs(task).map((ref) => ({ task, ref, owner }))
      : []
  })
}

async function readSnapshots(file: string): Promise<Record<string, AdoPullRequestSnapshot>> {
  try {
    const parsed: unknown = JSON.parse(await readFile(file, 'utf8'))
    return Object.fromEntries(
      Object.entries(isJsonRecord(parsed) ? parsed : {}).flatMap(([key, raw]) => {
        const snapshot = parseAdoPullRequestSnapshot(raw)
        return snapshot ? [[key, snapshot]] : []
      })
    )
  } catch {
    return {}
  }
}

export function startAdoPullRequestWatch(deps: {
  board: ArcoBoard
  onReview: (review: ArcoAdoPullRequestReview) => void
  call?: OrcaRuntimeCall
}): AdoPullRequestWatch {
  const call = deps.call ?? orcaRuntimeCall
  const file = join(deps.board.dir, SNAPSHOT_FILE)
  const reads = new Map<string, { review: ArcoAdoPullRequestReview | null; at: number }>()
  const snapshots = readSnapshots(file)
  let timer: ReturnType<typeof setTimeout> | null = null
  let running = false
  let failedRounds = 0
  let lastAutolink = 0

  const read = async (ref: ArcoAdoPullRequestRef) => {
    const review = await readAdoPullRequestReview(ref).catch(() => null)
    reads.set(refKey(ref), { review, at: Date.now() })
    if (review) {
      deps.onReview(review)
    }
    return review
  }

  const tell = async (item: Watched, review: ArcoAdoPullRequestReview, handle: string | null) => {
    const known = await snapshots
    const key = refKey(item.ref)
    const news = adoPullRequestNews(known[key], review, await readAdoSelfId(item.ref.org))
    if (news.length > 0) {
      if (!handle) {
        // Kept unread: the front hears it once an agent runs in it.
        return
      }
      const workItemId =
        (item.task.adoRef?.workItemId ?? 0) > 0 ? item.task.adoRef!.workItemId : null
      const message = adoPullRequestNewsMessage(review, news, workItemId)
      await call('orchestration.send', { to: handle, from: 'arco-board', ...message })
    }
    known[key] = adoPullRequestSnapshot(review)
  }

  /** One round over the watched PRs and the panes' waits; false when every read failed. */
  const poll = async (watched: readonly Watched[]): Promise<boolean> => {
    let answered = await pollPaneWatches(deps.board.prWatches.list(), {
      read,
      selfId: readAdoSelfId,
      remove: (id) => deps.board.prWatches.remove(id),
      call
    })
    const waiting = tasksAwaitingPullRequest(deps.board.store.todos)
    const autolink = waiting.length > 0 && Date.now() - lastAutolink >= AUTOLINK_MS
    if (watched.length === 0 && !autolink) {
      return answered
    }
    const fronts = await readBoardFronts(call)
    if (autolink) {
      lastAutolink = Date.now()
      await linkFrontPullRequests(waiting, fronts, call)
      // A round that only looks for new PRs keeps its pace: there is no read to fail.
      answered ||= watched.length === 0
    }
    if (watched.length === 0) {
      return answered
    }
    const terminals = await readFrontTerminals(call)
    for (const item of watched) {
      const front = fronts.find((entry) => entry.id === item.owner.id && !entry.isArchived)
      const review = front ? await read(item.ref) : null
      if (review) {
        answered = true
        await tell(
          item,
          review,
          frontAgentTerminal(terminals, item.owner.id, item.owner.tabId)
        ).catch((error: unknown) =>
          console.error(`[arco-board] PR !${item.ref.id}: the front was not told`, error)
        )
      }
    }
    await writeFile(file, `${JSON.stringify(await snapshots)}\n`)
    return answered
  }

  const schedule = (ms: number) => {
    if (timer) {
      clearTimeout(timer)
    }
    timer = setTimeout(round, ms)
    timer.unref?.()
  }

  // Idle without a watched PR: a board change arms it again.
  async function round(): Promise<void> {
    timer = null
    const watched = watchedPullRequests(deps.board.store.todos)
    const idle =
      watched.length === 0 &&
      deps.board.prWatches.list().length === 0 &&
      tasksAwaitingPullRequest(deps.board.store.todos).length === 0
    if (idle || running) {
      return
    }
    running = true
    const answered = await poll(watched).catch((error: unknown) => {
      console.error('[arco-board] the PR watch failed', error)
      return false
    })
    running = false
    failedRounds = answered ? 0 : failedRounds + 1
    schedule(Math.min(POLL_MS * 2 ** failedRounds, MAX_BACKOFF_MS))
  }

  const arm = () => {
    if (!timer && !running) {
      schedule(FIRST_POLL_MS)
    }
  }
  const unsubscribe = deps.board.store.subscribe(arm)
  const unsubscribeWaits = deps.board.prWatches.subscribe(arm)
  schedule(FIRST_POLL_MS)

  return {
    read: (ref) => {
      const cached = reads.get(refKey(ref))
      return cached && Date.now() - cached.at < FRESH_MS
        ? Promise.resolve(cached.review)
        : read(ref)
    },
    stop: () => {
      unsubscribe()
      unsubscribeWaits()
      if (timer) {
        clearTimeout(timer)
      }
    }
  }
}
