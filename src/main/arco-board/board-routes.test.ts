import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { TodoItem } from '../../shared/arco-board/task-types'
import { makeFrontDirectory } from './board-fronts'
import { createBoardRoutes, type BoardRoute, type BoardRouteName } from './board-routes'
import {
  detachedSessionDirectory,
  orphanOwner,
  type BoardSessionDirectory
} from './board-session-directory'
import { BoardStore } from './board-store'

const ctx = { callerSessionId: null }

function seed(id: string, title: string, extra: Partial<TodoItem> = {}): TodoItem {
  return {
    id,
    title,
    completed: false,
    tags: [],
    priority: 'normal',
    status: 'todo',
    createdAt: 1,
    ...extra
  }
}

// Fronts are worktrees; these answer for any id, the way an open worktree list would.
const openFronts = (open: (id: string) => boolean): BoardSessionDirectory => ({
  resolveOwner: (ref, scope) => {
    const id = ref.trim() && ref !== 'current' ? ref.trim() : scope.callerSessionId?.trim()
    return id ? { owner: orphanOwner(id, scope.sessionCwd) } : { error: 'sem frente' }
  },
  isOpen: (front) => open(front.id),
  cwdOf: () => null
})

describe('board routes (Arco 3 contract)', () => {
  let dir: string
  let store: BoardStore
  let routes: Record<BoardRouteName, BoardRoute>
  let deps: { store: BoardStore; sessions: BoardSessionDirectory }

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'arco-board-routes-'))
    store = await BoardStore.open(dir)
    deps = { store, sessions: detachedSessionDirectory }
    routes = createBoardRoutes(deps)
    store.putProject({
      id: 'projAPI0000000000000x',
      name: 'API',
      defaultCwd: '/abs/api',
      createdAt: 1
    })
    store.addTodo(seed('aorOzGxfwrTzc17cf9hp_', '[MEU PR] 12538 deploy HML'), 'cli')
    store.addTodo(seed('aorQ1111111111111111x', '[REVIEW] 11181 cronograma'), 'cli')
    store.addTodo(seed('Zz9Kp00000000000000xx', 'revisar cronograma do release'), 'cli')
  })

  afterEach(async () => {
    await store.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('resolves refs by full id, 3+ prefix and unique title piece, and names the ambiguity', () => {
    const show = (ref: string) => routes['todo/show']({ ref }, ctx)
    expect(show('AOROZGXFWRTZC17CF9HP_')).toMatchObject({
      ok: true,
      data: { todo: { id: 'aorOzGxfwrTzc17cf9hp_' } }
    })
    expect(show('aorOz')).toMatchObject({
      ok: true,
      data: { todo: { id: 'aorOzGxfwrTzc17cf9hp_' } }
    })
    expect(show('aor')).toEqual({
      ok: false,
      message:
        '"aor" corresponde a 2 tarefas: aorOzGxf [MEU PR] 12538 deploy HML; aorQ1111 [REVIEW] 11181 cronograma…'
    })
    expect(show('Zz')).toEqual({ ok: false, message: 'Nenhuma tarefa encontrada para "Zz".' })
    expect(show('release')).toMatchObject({
      ok: true,
      data: { todo: { id: 'Zz9Kp00000000000000xx' } }
    })
    expect(show('12538')).toMatchObject({ ok: true })
    expect(routes['todo/edit']({ ref: ' ' }, ctx)).toEqual({
      ok: false,
      message: 'Informe qual tarefa editar.'
    })
  })

  it('add normalizes and files by the caller directory; an unknown project refuses', () => {
    routes.todo(
      {
        title: `  ${'t'.repeat(250)}  `,
        tags: ['#PR', 'pr', 'a b', 'x'.repeat(30), 'c', 'd', 'e', 'f', 'g'],
        kind: 'task',
        status: 'in-progress',
        priority: 'high',
        notes: 'nota\r\n'
      },
      ctx
    )
    const created = store.todos.find((todo) => todo.title.startsWith('ttt'))!
    expect(created).toMatchObject({
      title: 't'.repeat(200),
      tags: ['pr', 'ab', 'x'.repeat(24), 'c', 'd', 'e'],
      kind: 'task',
      status: 'task_in_progress',
      priority: 'high',
      notes: 'nota'
    })
    expect(created.id).toMatch(/^[A-Za-z0-9_-]{21}$/)
    const viaCwd = routes.todo({ title: 'no diretório', tags: [], cwd: '/abs/api/sub' }, ctx)
    expect(viaCwd).toMatchObject({
      ok: true,
      data: { todo: { projectId: 'projAPI0000000000000x' } }
    })
    expect(routes.todo({ title: 'x', project: 'Mobile' }, ctx)).toEqual({
      ok: false,
      message:
        'Nenhum projeto atende por "Mobile". Veja os projetos com orca todo project list, ou crie um com orca todo project add "Mobile" --cwd <dir>.'
    })
  })

  it('one review task per PR: a second is refused, the first one done included', () => {
    const review = (title: string, extra: Record<string, unknown> = {}) =>
      routes.todo({ title, kind: 'review', project: 'API', ...extra }, ctx)
    const pr = (org: string) => `https://dev.azure.com/${org}/WEB/_git/WEB/pullrequest/12870`
    store.addTodo(
      seed('bKreview0000000000000', '[REVIEW] PR 12870 criar produtos', {
        kind: 'review',
        status: 'done',
        completed: true,
        projectId: 'projAPI0000000000000x',
        adoRef: { org: 'Acme', project: 'WEB', workItemId: 0, prs: [{ id: 12870 }] }
      }),
      'cli'
    )
    const count = store.todos.length

    const linked = review('[REVIEW] HU21 criar produtos', { adoRefInput: pr('acme') })
    expect(linked).toMatchObject({ ok: false, message: expect.stringContaining('bKreview') })
    expect(review('[REVIEW] PR 12870 de novo')).toMatchObject({ ok: false })
    expect(store.todos).toHaveLength(count)

    expect(review('[REVIEW] outro host', { adoRefInput: pr('outra') })).toMatchObject({ ok: true })
    expect(review('[REVIEW] PR 12871 outro PR')).toMatchObject({ ok: true })
    expect(
      routes.todo({ title: '[TASK] ajuste', kind: 'task', adoRefInput: pr('acme') }, ctx)
    ).toMatchObject({ ok: true })
  })

  it('edits check everything first: oversize notes refuse the whole edit and change nothing', () => {
    const before = store.getTodo('Zz9Kp00000000000000xx')
    const refused = routes['todo/edit'](
      { ref: 'Zz9Kp', title: 'novo', notes: 'a'.repeat(20_000), appendNotes: 'b'.repeat(12_000) },
      ctx
    )
    expect(refused).toEqual({
      ok: false,
      message: 'Notas grandes demais: 32002 caracteres, o limite e 32000. Nada foi gravado.'
    })
    expect(store.getTodo('Zz9Kp00000000000000xx')).toBe(before)
    routes['todo/edit']({ ref: 'Zz9Kp', notes: 'um' }, ctx)
    routes['todo/edit']({ ref: 'Zz9Kp', appendNotes: 'dois' }, ctx)
    expect(store.getTodo('Zz9Kp00000000000000xx')?.notes).toBe('um\n\ndois')
  })

  it('reads statuses against the kind, aliases included, and keeps done in sync', async () => {
    const edit = (args: Record<string, unknown>) =>
      routes['todo/edit']({ ref: 'aorOz', ...args }, ctx)
    expect(edit({ kind: 'pr', status: 'review' })).toMatchObject({
      data: { todo: { kind: 'pr', status: 'pr_waiting_review' } }
    })
    expect(edit({ status: 'task-todo' })).toEqual({
      ok: false,
      message:
        'Status task-todo não existe para tarefas do tipo pr (use: pr-draft | pr-waiting-review | pr-changes-requested | pr-waiting-revote | pr-approved | pr-waiting-hml | paused | done)'
    })
    expect(edit({ status: 'doing' })).toMatchObject({ ok: true })
    expect(store.getTodo('aorOzGxfwrTzc17cf9hp_')?.status).toBe('pr_changes_requested')
    edit({ status: 'done' })
    const done = store.getTodo('aorOzGxfwrTzc17cf9hp_')!
    expect(done).toMatchObject({ completed: true, status: 'done' })
    expect(store.todos.at(-1)?.id).toBe(done.id)
    edit({ status: 'todo' })
    expect(store.getTodo('aorOzGxfwrTzc17cf9hp_')).not.toHaveProperty('completedAt')
    const history = (await store.events.historyOf(done.id)).map(
      (event) => `${event.from}>${event.to}`
    )
    expect(history).toEqual([
      'null>todo',
      'todo>pr_draft',
      'pr_draft>pr_waiting_review',
      'pr_waiting_review>pr_changes_requested',
      'pr_changes_requested>done',
      'done>pr_draft'
    ])
  })

  it('refuses to take a task an open front holds unless forced', () => {
    deps.sessions = openFronts((id) => id === 'repo::/abs/api-a')
    const holder = { callerSessionId: 'repo::/abs/api-a' }
    routes['todo/edit']({ ref: 'aorOz', session: 'current' }, holder)
    const other = { callerSessionId: 'repo::/abs/api-b' }
    expect(routes['todo/edit']({ ref: 'aorOz', session: 'current' }, other)).toEqual({
      ok: false,
      message:
        'A tarefa já é da frente api-a. Use --force para transferir, ou --clear-session antes.'
    })
    expect(routes['todo/link']({ ref: 'aorOz', check: true }, other)).toMatchObject({ ok: false })
    expect(routes['todo/link']({ ref: 'aorOz', force: true }, other)).toMatchObject({ ok: true })
    expect(store.getTodo('aorOzGxfwrTzc17cf9hp_')?.session?.id).toBe('repo::/abs/api-b')
  })

  it("ties a task to a tab on a project's own folder, never to the folder", () => {
    const folder = {
      id: 'r1::/abs/api',
      repoId: 'r1',
      path: '/abs/api',
      displayName: 'main',
      branch: 'refs/heads/main',
      isMainWorktree: true,
      isArchived: false
    }
    const tabA = '6bf2fdce-87ff-420c-954d-10f3f23dfb7d'
    const tabB = 'e70cece8-2436-4f5d-bb72-219eb7c25b11'
    const terminals = [tabA, tabB].map((tabId) => ({
      handle: tabId,
      worktreeId: folder.id,
      tabId,
      title: null
    }))
    deps.sessions = makeFrontDirectory(() => store.projects, [folder], terminals)
    const inTab = (tabId: string) => ({
      callerSessionId: folder.id,
      callerPaneKey: `${tabId}:11111111-1111-4111-8111-111111111111`
    })

    routes['todo/link']({ ref: 'aorOz' }, inTab(tabA))
    expect(store.getTodo('aorOzGxfwrTzc17cf9hp_')?.session).toMatchObject({
      id: folder.id,
      tabId: tabA
    })
    expect(routes['todo/current']({}, inTab(tabB))).toMatchObject({ ok: false })
    expect(routes['todo/link']({ ref: 'aorOz' }, inTab(tabB))).toEqual({
      ok: false,
      message:
        'A tarefa já é da frente main (6bf2fdce). Use --force para transferir, ou --clear-session antes.'
    })
    expect(routes['todo/edit']({ ref: 'aorQ1', session: 'main' }, ctx)).toMatchObject({
      ok: false
    })
  })

  it('current: the pane link before the front, an open task before a done one', () => {
    deps.sessions = openFronts(() => true)
    const front = { callerSessionId: 'repo::/abs/api-a', callerPaneKey: 'tab1:leaf1' }
    routes['todo/link']({ ref: 'Zz9Kp' }, { ...front, callerPaneKey: 'tab1:leaf2' })
    routes['todo/link']({ ref: 'aorQ1' }, front)
    expect(routes['todo/current']({}, front)).toMatchObject({
      data: { todo: { id: 'aorQ1111111111111111x' }, sessionId: 'repo::/abs/api-a' }
    })
    routes['todo/edit']({ ref: 'aorQ1', status: 'done' }, ctx)
    expect(routes['todo/current']({}, front)).toMatchObject({
      data: { todo: { id: 'Zz9Kp00000000000000xx' } }
    })
    expect(routes['todo/current']({}, { callerSessionId: 'repo::/abs/elsewhere' })).toEqual({
      ok: false,
      message:
        'Nenhuma tarefa ligada a esta frente. Ligue uma com orca todo link <ref>, ou veja o quadro com orca todo list.'
    })
  })
})
