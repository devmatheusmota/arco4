import { expect, it } from 'vitest'
import { createArcoSendQueue, type ComposerHold, type SendTarget } from './arco-send-queue'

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
