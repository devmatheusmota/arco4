// session_send's delivery: a message never goes into a composer that holds the person's draft. It
// waits, in order with the others for that pane, until the draft is sent or erased, then goes in.
// A held message is never dropped for having waited too long; only a pane that closed drops it.

export type ComposerHold = 'prompt' | 'draft' | 'restoring' | null

export type SendTarget = { paneKey: string; handle: string; ptyId: string; agent: string }

export type SendQueueDeps = {
  /** The pane's composer right now, read in process. */
  holdFor: (ptyId: string) => ComposerHold
  /** Whether the pane has a dialog open for the person (a permission, a question). */
  isAsking: (target: SendTarget) => Promise<boolean>
  /** Types the text and submits it; false when the app refused the write. */
  write: (target: SendTarget, text: string) => Promise<boolean>
  /** The pane as it is now (its handle changes when its process restarts); null once it closed. */
  refresh: (target: SendTarget) => Promise<SendTarget | null>
  retryMs?: number
  setTimer?: (run: () => void, ms: number) => unknown
}

type Pending = { text: string }
type Lane = { target: SendTarget; pending: Pending[] }

export type SendOutcome = 'delivered' | 'queued'

const REFRESH_EVERY = 10

export function createArcoSendQueue(deps: SendQueueDeps) {
  const lanes = new Map<string, Lane>()
  const retryMs = deps.retryMs ?? 1000
  const setTimer = deps.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms).unref())

  async function tryDeliverHead(lane: Lane): Promise<boolean> {
    const head = lane.pending[0]
    if (!head) {
      return true
    }
    if (deps.holdFor(lane.target.ptyId) !== null || (await deps.isAsking(lane.target))) {
      return false
    }
    if (!(await deps.write(lane.target, head.text))) {
      return false
    }
    lane.pending.shift()
    return true
  }

  async function drain(lane: Lane): Promise<void> {
    let tick = 0
    while (lane.pending.length > 0) {
      let delivered = false
      try {
        delivered = await tryDeliverHead(lane)
      } catch (error) {
        console.warn('[arco] a held message could not go in yet', error)
      }
      if (delivered) {
        continue
      }
      tick += 1
      if (tick % REFRESH_EVERY === 0) {
        const fresh = await deps.refresh(lane.target).catch(() => lane.target)
        if (!fresh) {
          console.warn(
            `[arco] pane ${lane.target.paneKey} closed with ${lane.pending.length} message(s) waiting`
          )
          lane.pending.length = 0
          break
        }
        lane.target = fresh
      }
      await new Promise<void>((resolve) => setTimer(resolve, retryMs))
    }
    lanes.delete(lane.target.paneKey)
  }

  return {
    /** Delivers now when the composer is free and nothing waits before it; otherwise queues. */
    async submit(target: SendTarget, text: string): Promise<SendOutcome> {
      const existing = lanes.get(target.paneKey)
      if (existing) {
        existing.target = target
        existing.pending.push({ text })
        return 'queued'
      }
      const lane: Lane = { target, pending: [{ text }] }
      lanes.set(target.paneKey, lane)
      const delivered = await tryDeliverHead(lane).catch(() => false)
      if (lane.pending.length === 0) {
        lanes.delete(target.paneKey)
      } else {
        // Held, or a message for this pane arrived while this one was going in.
        void drain(lane)
      }
      return delivered ? 'delivered' : 'queued'
    },
    waiting(paneKey: string): number {
      return lanes.get(paneKey)?.pending.length ?? 0
    }
  }
}

export type ArcoSendQueue = ReturnType<typeof createArcoSendQueue>
