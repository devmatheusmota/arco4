import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeFront } from './front-close'
import type { OrcaRuntimeCall } from './orca-runtime-call'

const FRONTS = [
  { id: 'r1::/p/api', repoId: 'r1', path: '/p/api', displayName: 'API', isMainWorktree: true },
  {
    id: 'r1::/p/api-25458',
    repoId: 'r1',
    path: '/p/api-25458',
    displayName: 'refinamento-25458',
    branch: 'refs/heads/pbi/25458',
    isMainWorktree: false
  }
].map((front) => ({ isArchived: false, branch: '', ...front }))

function fakeRuntime(dirtyEntries: number) {
  const calls: { method: string; params: unknown }[] = []
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: each method answers the shape front-close reads from the real runtime
  const call = (async (method: string, params?: unknown) => {
    calls.push({ method, params })
    switch (method) {
      case 'worktree.list':
        return { worktrees: FRONTS }
      case 'git.status':
        return { entries: Array.from({ length: dirtyEntries }, () => ({})) }
      case 'terminal.resolvePane':
        return { terminal: { handle: 'term-7', title: 'revisar o card' } }
      default:
        return {}
    }
  }) as OrcaRuntimeCall
  return { call, methods: () => calls.map((entry) => entry.method) }
}

describe('orca front close', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('never removes a worktree with uncommitted changes unless forced, and answers before it closes', async () => {
    const dirty = fakeRuntime(3)
    const refused = await closeFront({}, { worktreeId: 'r1::/p/api-25458' }, dirty.call)
    expect(refused).toMatchObject({ ok: false })
    await vi.runAllTimersAsync()
    expect(dirty.methods()).not.toContain('worktree.rm')

    const forced = fakeRuntime(3)
    const answer = await closeFront({ front: 'refinamento-25458', force: true }, {}, forced.call)
    expect(answer).toMatchObject({
      ok: true,
      data: { kind: 'worktree', front: 'r1::/p/api-25458' }
    })
    expect(forced.methods()).not.toContain('worktree.rm')
    await vi.runAllTimersAsync()
    expect(forced.methods()).toContain('worktree.rm')
  })

  it("closes only the caller's tab when the front is the project's own folder", async () => {
    const runtime = fakeRuntime(5)
    const answer = await closeFront(
      {},
      { worktreeId: 'r1::/p/api', paneKey: 't1:l1' },
      runtime.call
    )
    expect(answer).toMatchObject({ ok: true, data: { kind: 'tab' } })
    await vi.runAllTimersAsync()
    expect(runtime.methods()).toEqual([
      'worktree.list',
      'terminal.resolvePane',
      'terminal.closeTab'
    ])
  })
})
