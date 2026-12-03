// session_send's delivery: a message never goes into a composer that holds the person's draft. It
// waits, in order with the others for that pane, until the draft is sent or erased, then goes in.
// A held message is never dropped for having waited too long; only a pane that closed drops it.
// Held messages outlive an app restart: `persist` saves them and `restore` puts them back.

export type ComposerHold = 'prompt' | 'draft' | 'restoring' | null

export type SendTarget = { paneKey: string; handle: string; ptyId: string; agent: string }

/** One pane's waiting messages as saved to disk, oldest first. */
export type HeldLane = { target: SendTarget; texts: string[] }

export type SendQueueDeps = {
  /** The pane's composer right now, read in process. */
  holdFor: (ptyId: string) => ComposerHold
  /** Whether the pane has a dialog open for the person (a permission, a question). */
  isAsking: (target: SendTarget) => Promise<boolean>
  /** Types the text and submits it; false when the app refused the write. */
  write: (target: SendTarget, text: string) => Promise<boolean>
  /** The pane as it is now (its handle changes when its process restarts); null once it closed. */
  refresh: (target: SendTarget) => Promise<SendTarget | null>
  /** Called with every pane's waiting messages after each change. */
  persist?: (lanes: HeldLane[]) => void
  retryMs?: number
  setTimer?: (run: () => void, ms: number) => unknown
}

type Pending = { text: string }
// `stale`: restored from disk; its handle may now name another terminal, so it is looked up first.
type Lane = { target: SendTarget; pending: Pending[]; stale: boolean; staleTicks: number }

export type SendOutcome = 'delivered' | 'queued'

const REFRESH_EVERY = 10
// After a restart panes come back over a few seconds; a restored message waits this many retries.
const RESTORE_GRACE_TICKS = 300

export function createArcoSendQueue(deps: SendQueueDeps) {
  const lanes = new Map<string, Lane>()
  const retryMs = deps.retryMs ?? 1000
  const setTimer = deps.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms).unref())
  const wait = (): Promise<void> => new Promise<void>((resolve) => setTimer(resolve, retryMs))

  function save(): void {
    deps.persist?.(
      [...lanes.values()]
        .filter((lane) => lane.pending.length > 0)
        .map((lane) => ({ target: lane.target, texts: lane.pending.map(({ text }) => text) }))
    )
  }

  /** True once the restored lane names its pane's live terminal; false while it may still come back. */
  async function settleStale(lane: Lane): Promise<boolean | 'gone'> {
    const fresh = await deps.refresh(lane.target).catch(() => null)
    if (fresh) {
      lane.target = fresh
      lane.stale = false
      return true
    }
    lane.staleTicks += 1
    return lane.staleTicks > RESTORE_GRACE_TICKS ? 'gone' : false
  }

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
    save()
    return true
  }

  async function drain(lane: Lane): Promise<void> {
    let tick = 0
    while (lane.pending.length > 0) {
      if (lane.stale) {
        const settled = await settleStale(lane)
        if (settled === 'gone') {
          console.warn(
            `[arco] pane ${lane.target.paneKey} did not come back with ${lane.pending.length} message(s) waiting`
          )
          lane.pending.length = 0
          break
        }
        if (!settled) {
          await wait()
          continue
        }
      }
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
      await wait()
    }
    lanes.delete(lane.target.paneKey)
    save()
  }

  return {
    /** Delivers now when the composer is free and nothing waits before it; otherwise queues. */
    async submit(target: SendTarget, text: string): Promise<SendOutcome> {
      const existing = lanes.get(target.paneKey)
      if (existing) {
        existing.target = target
        existing.stale = false
        existing.pending.push({ text })
        save()
        return 'queued'
      }
      const lane: Lane = { target, pending: [{ text }], stale: false, staleTicks: 0 }
      lanes.set(target.paneKey, lane)
      save()
      const delivered = await tryDeliverHead(lane).catch(() => false)
      if (lane.pending.length === 0) {
        lanes.delete(target.paneKey)
        save()
      } else {
        // Held, or a message for this pane arrived while this one was going in.
        void drain(lane)
      }
      return delivered ? 'delivered' : 'queued'
    },
    /** Puts back the messages a previous run left waiting; each goes in once its pane is live again. */
    restore(saved: readonly HeldLane[]): void {
      for (const { target, texts } of saved) {
        if (texts.length === 0 || lanes.has(target.paneKey)) {
          continue
        }
        const lane: Lane = {
          target,
          pending: texts.map((text) => ({ text })),
          stale: true,
          staleTicks: 0
        }
        lanes.set(target.paneKey, lane)
        void drain(lane)
      }
    },
    waiting(paneKey: string): number {
      return lanes.get(paneKey)?.pending.length ?? 0
    }
  }
}

export type ArcoSendQueue = ReturnType<typeof createArcoSendQueue>
