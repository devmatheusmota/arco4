// One copy of the board for the window: the Tasks page and every front's card read it, so a
// change in main costs one read however many cards show a task.
import type { ArcoBoardSnapshot } from '../../../../shared/arco-board/arco-board-ipc-types'

export type ArcoBoardSnapshotView = {
  snapshot: ArcoBoardSnapshot | null
  /** Set when the board could not be read; the page shows it with a retry. */
  error: string | null
}

let view: ArcoBoardSnapshotView = { snapshot: null, error: null }
const listeners = new Set<() => void>()
let stopChanges: (() => void) | null = null
let inFlight: Promise<void> | null = null
let again = false
let newest = -1

function publish(next: ArcoBoardSnapshotView): void {
  view = next
  for (const listener of listeners) {
    listener()
  }
}

/** One read at a time; changes during it ask for exactly one more, which the promise waits for. */
export function reloadArcoBoardSnapshot(unavailable: () => string): Promise<void> {
  const api = window.api?.arcoBoard
  if (!api) {
    publish({ snapshot: view.snapshot, error: unavailable() })
    return Promise.resolve()
  }
  if (inFlight) {
    again = true
    return inFlight
  }
  const read = async (): Promise<void> => {
    do {
      again = false
      try {
        const next = await api.getSnapshot()
        // A reply older than what is shown loses to it.
        if (next.revision >= newest) {
          newest = next.revision
          publish({ snapshot: next, error: null })
        }
      } catch (caught) {
        publish({
          snapshot: view.snapshot,
          error: caught instanceof Error ? caught.message : String(caught)
        })
      }
    } while (again)
  }
  inFlight = read().finally(() => {
    inFlight = null
  })
  return inFlight
}

/** The first reader starts the reads and the change pings; the last one stops the pings. */
export function subscribeArcoBoardSnapshot(
  listener: () => void,
  unavailable: () => string
): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    stopChanges =
      window.api?.arcoBoard?.onChanged(() => void reloadArcoBoardSnapshot(unavailable)) ?? null
    void reloadArcoBoardSnapshot(unavailable)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      stopChanges?.()
      stopChanges = null
    }
  }
}

export function readArcoBoardSnapshot(): ArcoBoardSnapshotView {
  return view
}
