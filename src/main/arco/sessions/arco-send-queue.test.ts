import { expect, it } from 'vitest'
import {
  createArcoSendQueue,
  type ComposerHold,
  type HeldLane,
  type SendTarget
} from './arco-send-queue'

const target: SendTarget = {
  paneKey: 'tab:leaf',
  handle: 'term_1',
  ptyId: 'pty-1',
  agent: 'claude'
}

function harness(initialHold: ComposerHold) {
  let hold = initialHold
  const written: string[] = []
  const timers: (() => void)[] = []
  const queue = createArcoSendQueue({
    holdFor: () => hold,
    isAsking: async () => false,
    write: async (_target, text) => {
      written.push(text)
      return true
    },
    refresh: async (current) => current,
    setTimer: (run) => timers.push(run)
  })
  const tick = async (times: number): Promise<void> => {
    for (let index = 0; index < times; index += 1) {
      await new Promise((resolve) => setImmediate(resolve))
      timers.shift()?.()
    }
    await new Promise((resolve) => setImmediate(resolve))
  }
  return { queue, written, tick, setHold: (next: ComposerHold) => (hold = next) }
}

it('never types over a draft, however long it stays, and delivers in order once it clears', async () => {
  const { queue, written, tick, setHold } = harness('draft')

  expect(await queue.submit(target, 'primeira')).toBe('queued')
  expect(await queue.submit(target, 'segunda')).toBe('queued')
  // Far past Orca's 10-minute draft cap at one retry per tick: still held, nothing dropped.
  await tick(1200)
  expect(written).toEqual([])
  expect(queue.waiting(target.paneKey)).toBe(2)

  setHold(null)
  await tick(3)
  expect(written).toEqual(['primeira', 'segunda'])
  expect(queue.waiting(target.paneKey)).toBe(0)
})

it('delivers at once when the composer is free', async () => {
  const { queue, written } = harness(null)

  expect(await queue.submit(target, 'agora')).toBe('delivered')
  expect(written).toEqual(['agora'])
})

async function runTimers(timers: (() => void)[], times: number): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await new Promise((resolve) => setImmediate(resolve))
    timers.shift()?.()
  }
  await new Promise((resolve) => setImmediate(resolve))
}

it('keeps held messages across a restart and sends them to the pane, never to its old terminal', async () => {
  let saved: HeldLane[] = []
  const first = createArcoSendQueue({
    holdFor: () => 'draft',
    isAsking: async () => false,
    write: async () => true,
    refresh: async (current) => current,
    persist: (lanes) => (saved = lanes),
    setTimer: () => undefined
  })
  await first.submit(target, 'primeira')
  await first.submit(target, 'segunda')
  expect(saved).toEqual([{ target, texts: ['primeira', 'segunda'] }])

  // Next run: the pane's terminal reattaches a while after boot, under a new handle.
  const writes: string[] = []
  const timers: (() => void)[] = []
  let reattached = false
  const second = createArcoSendQueue({
    holdFor: () => null,
    isAsking: async () => false,
    write: async (to, text) => {
      writes.push(`${to.handle}:${text}`)
      return true
    },
    refresh: async (current) =>
      reattached ? { ...current, handle: 'term_9', ptyId: 'pty-9' } : null,
    persist: (lanes) => (saved = lanes),
    setTimer: (run) => timers.push(run)
  })
  second.restore(JSON.parse(JSON.stringify(saved)))
  await runTimers(timers, 20)
  expect(writes).toEqual([])
  expect(second.waiting(target.paneKey)).toBe(2)

  reattached = true
  await runTimers(timers, 3)
  expect(writes).toEqual(['term_9:primeira', 'term_9:segunda'])
  expect(saved).toEqual([])
})
