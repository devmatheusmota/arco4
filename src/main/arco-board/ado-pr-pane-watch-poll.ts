// One round over the panes' PR waits: the first news since a wait was made, or its deadline, goes
// to the pane that asked, and the wait ends, as a GitHub watch-pr does.
import {
  adoPullRequestNews,
  adoPullRequestNewsMessage
} from '../../shared/arco-board/ado-pull-request-news'
import type {
  ArcoAdoPullRequestRef,
  ArcoAdoPullRequestReview
} from '../../shared/arco-board/ado-pull-request-review'
import {
  adoPrPaneWatchDeadlineMessage,
  withAdoPrPaneWatchPrompt,
  type AdoPrPaneWatch
} from '../../shared/arco-board/ado-pr-pane-watch'
import type { OrcaRuntimeCall } from './orca-runtime-call'

export type PaneWatchPollDeps = {
  read: (ref: ArcoAdoPullRequestRef) => Promise<ArcoAdoPullRequestReview | null>
  selfId: (org: string) => Promise<string | null>
  remove: (id: string) => void
  call: OrcaRuntimeCall
  now?: () => number
}

async function paneHandle(watch: AdoPrPaneWatch, call: OrcaRuntimeCall): Promise<string | null> {
  const resolved = await call<{ terminal?: { handle?: string } }>('terminal.resolvePane', {
    paneKey: watch.paneKey,
    worktreeId: watch.worktreeId
  }).catch(() => null)
  return resolved?.terminal?.handle ?? null
}

/** True when at least one PR read answered, so the watch's backoff can reset. */
export async function pollPaneWatches(
  watches: readonly AdoPrPaneWatch[],
  deps: PaneWatchPollDeps
): Promise<boolean> {
  let answered = false
  for (const watch of watches) {
    const due = (deps.now ?? Date.now)() >= watch.until
    const review = due ? null : await deps.read(watch.ref)
    answered ||= review !== null
    const news = review
      ? adoPullRequestNews(watch.baseline, review, await deps.selfId(watch.ref.org))
      : []
    if (!due && news.length === 0) {
      continue
    }
    const handle = await paneHandle(watch, deps.call)
    if (handle) {
      const message =
        review && news.length > 0
          ? withAdoPrPaneWatchPrompt(adoPullRequestNewsMessage(review, news, null), watch)
          : adoPrPaneWatchDeadlineMessage(watch)
      await deps.call('orchestration.send', { to: handle, from: 'arco-board', ...message })
    } else {
      console.warn(`[arco-board] PR !${watch.ref.id}: the pane that asked is gone; the wait ends`)
    }
    deps.remove(watch.id)
  }
  return answered
}
