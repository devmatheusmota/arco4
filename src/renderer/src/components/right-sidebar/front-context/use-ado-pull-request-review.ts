import { useEffect, useSyncExternalStore } from 'react'
import type {
  ArcoAdoPullRequestRef,
  ArcoAdoPullRequestReview
} from '../../../../../shared/arco-board/ado-pull-request-review'

// Main's watch pushes every read, so a front switch only asks again after this long.
const READ_TTL_MS = 60_000

type Read = { review: ArcoAdoPullRequestReview | null; at: number }

const reads = new Map<string, Read>()
const listeners = new Set<() => void>()
let unsubscribePush: (() => void) | null = null

const keyOf = (ref: ArcoAdoPullRequestRef): string =>
  `${ref.org}/${ref.project}/${ref.repository}!${ref.id}`.toLowerCase()

function store(key: string, review: ArcoAdoPullRequestReview | null): void {
  reads.set(key, { review, at: Date.now() })
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  unsubscribePush ??=
    window.api.arcoBoard?.onAdoPullRequestReview((review) => store(keyOf(review.ref), review)) ??
    null
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      unsubscribePush?.()
      unsubscribePush = null
    }
  }
}

/** The PR's reviewers, votes and open threads as main last read them; null until read. */
export function useAdoPullRequestReview(
  ref: ArcoAdoPullRequestRef | null
): ArcoAdoPullRequestReview | null {
  const key = ref ? keyOf(ref) : null
  const review = useSyncExternalStore(subscribe, () =>
    key ? (reads.get(key)?.review ?? null) : null
  )
  const org = ref?.org ?? null
  const project = ref?.project ?? null
  const repository = ref?.repository ?? null
  const id = ref?.id ?? null
  useEffect(() => {
    const api = window.api.arcoBoard
    if (!key || !org || !project || !repository || !id || !api) {
      return
    }
    const cached = reads.get(key)
    if (cached && Date.now() - cached.at < READ_TTL_MS) {
      return
    }
    void api
      .getAdoPullRequestReview({ org, project, repository, id })
      .catch(() => null)
      .then((answer) => store(key, answer))
  }, [key, org, project, repository, id])
  return review
}
