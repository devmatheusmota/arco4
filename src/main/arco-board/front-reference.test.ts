import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { frontReference } from '../../shared/arco-board/front-reference'
import { makeFrontDirectory, sessionRefNeedsTerminals, type FrontTerminal } from './board-fronts'
import { closeFront } from './front-close'
import type { OrcaRuntimeCall } from './orca-runtime-call'

const PROJECT = {
  id: 'r1::/p/api',
  repoId: 'r1',
  path: '/p/api',
  displayName: 'main',
  branch: 'refs/heads/main',
  isMainWorktree: true,
  isArchived: false
}
const WORKTREE = {
  id: 'r1::/w/api/refinamento-25862',
  repoId: 'r1',
  path: '/w/api/refinamento-25862',
  displayName: 'refinamento-25862',
  branch: 'refs/heads/pbi/25862',
  isMainWorktree: false,
  isArchived: false
}
const FRONTS = [PROJECT, WORKTREE]

const PROJECT_TAB = '6bf2fdce-87ff-420c-954d-10f3f23dfb7d'
const TERMINALS: FrontTerminal[] = [
  // A split tab on the project folder: two panes, one front.
  { handle: 'term_a', worktreeId: PROJECT.id, tabId: PROJECT_TAB, title: 'Terminal 1' },
  { handle: 'term_b', worktreeId: PROJECT.id, tabId: PROJECT_TAB, title: 'Terminal 1' },
  {
    handle: 'term_c',
    worktreeId: PROJECT.id,
    tabId: 'e70cece8-2436-4f5d-bb72-219eb7c25b11',
    title: 'Terminal 2'
  },
  {
    handle: 'term_d',
    worktreeId: WORKTREE.id,
    tabId: 'af77ac64-34be-4ef7-9db4-01c29c5ec1a4',
    title: 'Nível de atenção (#25862)'
  }
]

function fakeRuntime() {
  const calls: { method: string; params: unknown }[] = []
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: each method answers the shape the board reads from the real runtime
  const call = (async (method: string, params?: unknown) => {
    calls.push({ method, params })
    switch (method) {
      case 'worktree.list':
        return { worktrees: FRONTS }
      case 'terminal.list':
        return { terminals: TERMINALS }
      case 'git.status':
        return { entries: [] }
      default:
        return {}
    }
  }) as OrcaRuntimeCall
  return { call, calls }
}

const sessionOwner = (ref: string) =>
  makeFrontDirectory(
    () => [],
    FRONTS,
    sessionRefNeedsTerminals(FRONTS, ref) ? TERMINALS : []
  ).resolveOwner(ref, { callerSessionId: null })

describe('the front reference the app copies', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('names a worktree front by its display name, for front close and --session alike', async () => {
    const ref = frontReference(WORKTREE, TERMINALS[3]!.tabId!)
    expect(ref).toBe('refinamento-25862')
    expect(sessionRefNeedsTerminals(FRONTS, ref)).toBe(false)
    expect(sessionOwner(ref!)).toMatchObject({ owner: { id: WORKTREE.id } })

    const runtime = fakeRuntime()
    const closing = await closeFront({ front: ref! }, {}, runtime.call)
    expect(closing).toMatchObject({ ok: true, data: { kind: 'worktree', front: WORKTREE.id } })
    await vi.runAllTimersAsync()
    expect(runtime.calls.at(-1)).toMatchObject({
      method: 'worktree.rm',
      params: { worktree: `id:${WORKTREE.id}` }
    })
  })

  it("names a tab on the project's own folder by the start of its tab id", async () => {
    const ref = frontReference(PROJECT, PROJECT_TAB)
    expect(ref).toBe('6bf2fdce')
    expect(sessionRefNeedsTerminals(FRONTS, ref)).toBe(true)
    expect(sessionOwner(ref!)).toMatchObject({ owner: { id: PROJECT.id, tabId: PROJECT_TAB } })
    expect(sessionOwner('6bf2fdc')).toMatchObject({ error: expect.any(String) })

    const runtime = fakeRuntime()
    const closing = await closeFront({ front: ref! }, {}, runtime.call)
    expect(closing).toMatchObject({ ok: true, data: { kind: 'tab', front: PROJECT.id } })
    await vi.runAllTimersAsync()
    // Only that tab closes; the project folder and its other tab stay.
    expect(runtime.calls.at(-1)).toMatchObject({
      method: 'terminal.closeTab',
      params: { terminal: expect.stringMatching(/^term_[ab]$/) }
    })
    expect(runtime.calls.map((entry) => entry.method)).not.toContain('worktree.rm')
  })
})
