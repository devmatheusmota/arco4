import { expect, it } from 'vitest'
import { normalizePaneRef } from '../panes/arco-pane-ref'
import { matchFront, matchPane, type ArcoCallerScope } from './arco-session-match'
import { buildArcoView } from './arco-session-view'
import type { OrcaTerminal } from './arco-session-types'

const T1 = '11111111-1111-4111-8111-111111111111'
const T2 = '22222222-2222-4222-8222-222222222222'
const T3 = '33333333-3333-4333-8333-333333333333'
const LEAF = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const MAIN = 'repo1::/w/soa'
const FIX = 'repo1::/w/fix'

const terminal = (
  tabId: string,
  worktreeId: string,
  path: string,
  title: string
): OrcaTerminal => ({
  handle: `term_${tabId.slice(0, 4)}`,
  ptyId: `pty_${tabId.slice(0, 4)}`,
  worktreeId,
  worktreePath: path,
  tabId,
  leafId: LEAF,
  title,
  connected: true,
  writable: true,
  agentIdentity: 'claude',
  agentStatus: 'idle'
})

const refs: Record<string, string> = { [T1]: 'pa-3576', [T2]: 'pa-3577', [T3]: 'pa-4100' }

function view(
  scope: ArcoCallerScope = { sessionId: null, cwd: null },
  extraTerminals: OrcaTerminal[] = []
) {
  return buildArcoView(
    {
      projects: [{ id: 'repo:repo1', displayName: 'SOA', sourceRepoIds: ['repo1'] }],
      repos: [{ id: 'repo1', path: '/w/soa', displayName: 'soa' }],
      worktrees: [
        {
          id: MAIN,
          repoId: 'repo1',
          projectId: 'repo:repo1',
          path: '/w/soa',
          isMainWorktree: true
        },
        {
          id: FIX,
          repoId: 'repo1',
          projectId: 'repo:repo1',
          path: '/w/fix',
          displayName: 'fix login',
          isMainWorktree: false
        }
      ],
      terminals: [
        terminal(T1, MAIN, '/w/soa', 'pilha soa'),
        terminal(T2, MAIN, '/w/soa', 'segunda aba'),
        terminal(T3, FIX, '/w/fix', 'fix'),
        ...extraTerminals
      ]
    },
    scope,
    {
      factsFor: (paneKey) => ({ ref: refs[paneKey.split(':')[0]!]! }),
      // The second tab was opened into the first tab's front.
      tabFront: (tabId) => (tabId === T2 ? T1 : null),
      frontName: (frontId) => (frontId === T1 ? 'pilha SOA' : null)
    }
  )
}

it('leaves out a PTY Orca lists without a pane instead of failing the whole view', () => {
  // After a restart Orca lists shells that outlived their pane under `pty:<ptyId>` tab and leaf ids.
  const orphanId = `pty:${MAIN}@@93e8f365`
  const orphan: OrcaTerminal = {
    ...terminal(T1, MAIN, '/w/soa', ''),
    tabId: orphanId,
    leafId: orphanId,
    title: null
  }
  const listed = view({ sessionId: null, cwd: null }, [orphan])
  expect(listed.panes.map((pane) => pane.row.ref)).toEqual(['pa-3576', 'pa-3577', 'pa-4100'])
})

it('reads pa-N the way Arco 3 did', () => {
  expect(normalizePaneRef('pa-3576')).toBe('pa-3576')
  expect(normalizePaneRef(' PA-3576 ')).toBe('pa-3576')
  expect(normalizePaneRef('3576')).toBe('pa-3576')
  expect(normalizePaneRef('357')).toBeNull()
  expect(normalizePaneRef('pa-')).toBeNull()
})

it('resolves a pane by reference, id prefix, current and directory, and names the misses', () => {
  const v = view()
  const pick = (wanted: string, sessionId: string | null = null, cwd: string | null = null) => {
    const match = matchPane(v, wanted, { sessionId, cwd })
    return 'pane' in match ? match.pane.row.ref : match
  }
  expect(pick('4100')).toBe('pa-4100')
  expect(pick(T3.slice(0, 6))).toBe('pa-4100')
  expect(pick('pa-9999')).toEqual({ error: 'Nenhuma sessão do Arco com a referência pa-9999.' })
  expect(pick('current', `${T2}:${LEAF}`)).toBe('pa-3577')
  expect(pick('current', 'gone:x')).toEqual({ orphanId: 'gone:x' })
  expect(pick('current', null, '/w/fix/src')).toBe('pa-4100')
  expect(pick('current', null, '/w/soa')).toEqual({
    error:
      '2 sessões dividem este diretório: pa-3576 pilha soa; pa-3577 segunda aba. Passe --session <id> para dizer qual.'
  })
})

it('groups tabs opened into one front, and resolves a front by name, pane or current', () => {
  const v = view()
  const scope = { sessionId: `${T3}:${LEAF}`, cwd: null }
  const front = (wanted: string) => {
    const match = matchFront(v, wanted, scope)
    return 'front' in match ? match.front.name : match
  }
  expect(v.fronts.map((item) => item.name).sort()).toEqual(['fix login', 'pilha SOA'])
  expect(front('pilha soa')).toBe('pilha SOA')
  expect(front('pa-3577')).toBe('pilha SOA')
  expect(front('current')).toBe('fix login')
  expect(front('login')).toBe('fix login')
  expect(front('nada disso')).toEqual({ none: true })
  // A worktree front's short id is its own, not the repo prefix every worktree id starts with.
  const fix = v.fronts.find((item) => item.kind === 'worktree')!
  expect(fix.id.startsWith('repo1')).toBe(false)
  expect(front(fix.id.slice(0, 8))).toBe('fix login')
})
