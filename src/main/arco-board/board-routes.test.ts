import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { TodoItem } from '../../shared/arco-board/task-types'
import { TODO_MCP_TOOLS } from '../../shared/arco-board/todo-mcp-tools'
import { createBoardRoutes, type BoardRoute, type BoardRouteName } from './board-routes'
import { detachedSessionDirectory, type BoardSessionDirectory } from './board-session-directory'
import { BoardStore } from './board-store'

const tool = (name: string) => TODO_MCP_TOOLS.find((entry) => entry.name === name)!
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

describe('board routes (Arco 3 contract)', () => {
  let dir: string
  let store: BoardStore
  let routes: Record<BoardRouteName, BoardRoute>
  const deps: { store: BoardStore; sessions: BoardSessionDirectory } = {
    store: null as unknown as BoardStore,
    sessions: detachedSessionDirectory
  }
  // Through the MCP tool shape: payload -> route -> result, as the server does.
  const callTool = (name: string, args: Record<string, unknown>, caller: string | null = null) => {
    const definition = tool(name)
    const answer = routes[definition.route](definition.payload(args), { callerSessionId: caller })
    return answer.ok ? { ok: true, structured: definition.result(answer.data, args) } : answer
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'arco-board-routes-'))
    store = new BoardStore(dir)
    deps.store = store
    deps.sessions = detachedSessionDirectory
    routes = createBoardRoutes(deps)
    store.putProject({
      id: 'projSOA0000000000000x',
      name: 'SOA',
      defaultCwd: '/abs/soa',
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
    expect(show('pa-3576')).toEqual({
      ok: false,
      message:
        'pa-3576 tem cara de referência de pane, não de tarefa, e nenhum pane atende por ela. Veja os panes abertos com arco session list.'
    })
    deps.sessions = { ...detachedSessionDirectory, hasPaneRef: (ref) => ref === 'pa-3576' }
    expect(show('3576').ok === false && show('3576')).toMatchObject({
      message:
        'pa-3576 é um pane, não uma tarefa. Para mandar texto: arco session send pa-3576 <texto>. Para ver os panes: arco session list.'
    })
    expect(routes['todo/edit']({ ref: ' ' }, ctx)).toEqual({
      ok: false,
      message: 'Informe qual tarefa editar.'
    })
  })

  it('todo_add normalizes, files by the caller directory and answers the todoRow + notes', () => {
    const answer = callTool('todo_add', {
      title: `  ${'t'.repeat(250)}  `,
      tags: ['#PR', 'pr', 'a b', 'x'.repeat(30), 'c', 'd', 'e', 'f', 'g'],
      kind: 'task',
      status: 'in-progress',
      priority: 'high',
      notes: 'nota\r\n'
    })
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
    expect(answer).toEqual({
      ok: true,
      structured: {
        todo: {
          ref: created.id.slice(0, 8),
          id: created.id,
          title: 't'.repeat(200),
          kind: 'task',
          status: 'task-in-progress',
          priority: 'high',
          tags: ['pr', 'ab', 'x'.repeat(24), 'c', 'd', 'e'],
          notes: 'nota'
        }
      }
    })
    const viaCli = routes.todo({ title: 'no diretório', tags: [], cwd: '/abs/soa/sub' }, ctx)
    expect(viaCli.ok && (viaCli.data as { todo: TodoItem }).todo.projectId).toBe(
      'projSOA0000000000000x'
    )
    expect(routes.todo({ title: 'x', project: 'Medtest' }, ctx)).toEqual({
      ok: false,
      message:
        'Nenhum projeto atende por "Medtest". Veja os projetos com arco project list, ou crie um com arco project add "Medtest" --cwd <dir>.'
    })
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

  it('reads statuses against the kind, aliases included, and keeps done in sync', () => {
    const edit = (args: Record<string, unknown>) => callTool('todo_edit', { ref: 'aorOz', ...args })
    expect(edit({ kind: 'pr', status: 'review' })).toMatchObject({
      structured: { todo: { kind: 'pr', status: 'pr-waiting-review' } }
    })
    expect(routes['todo/edit']({ ref: 'aorOz', status: 'task-todo' }, ctx)).toEqual({
      ok: false,
      message:
        'Status task-todo não existe para tarefas do tipo pr (use: pr-draft | pr-waiting-review | pr-changes-requested | pr-waiting-revote | pr-approved | pr-waiting-hml | paused | done)'
    })
    expect(routes['todo/edit']({ ref: 'aorOz', status: 'doing' }, ctx)).toMatchObject({ ok: true })
    expect(store.getTodo('aorOzGxfwrTzc17cf9hp_')?.status).toBe('pr_changes_requested')
    callTool('todo_status', { ref: 'aorOz', status: 'done' })
    const done = store.getTodo('aorOzGxfwrTzc17cf9hp_')!
    expect(done).toMatchObject({ completed: true, status: 'done' })
    expect(store.todos.at(-1)?.id).toBe(done.id)
    callTool('todo_status', { ref: 'aorOz', status: 'todo' })
    expect(store.getTodo('aorOzGxfwrTzc17cf9hp_')).not.toHaveProperty('completedAt')
    const history = store.events.historyOf(done.id).map((event) => `${event.from}>${event.to}`)
    expect(history).toEqual([
      'null>todo',
      'todo>pr_draft',
      'pr_draft>pr_waiting_review',
      'pr_waiting_review>pr_changes_requested',
      'pr_changes_requested>done',
      'done>pr_draft'
    ])
  })

  it('lists raw tasks for the CLI (underscore) and rows for the MCP (hyphen, filtered)', () => {
    callTool(
      'todo_edit',
      { ref: 'aorOz', kind: 'task', status: 'in-progress', session: 'current' },
      'paneAAAAAAAAAAAAAAAAA'
    )
    const raw = routes['todo/list']({}, ctx)
    const listed = raw.ok ? (raw.data as { todos: TodoItem[] }).todos : []
    // A status change re-places the task at the end of the open block, as in Arco 3.
    expect(listed.map((todo) => todo.id.slice(0, 4))).toEqual(['aorQ', 'Zz9K', 'aorO'])
    expect(listed[2]).toMatchObject({
      status: 'task_in_progress',
      session: { id: 'paneAAAAAAAAAAAAAAAAA' }
    })
    expect(callTool('todo_list', { kind: 'task', status: 'task-in-progress' })).toEqual({
      ok: true,
      structured: {
        todos: [
          {
            ref: 'aorOzGxf',
            id: 'aorOzGxfwrTzc17cf9hp_',
            title: '[MEU PR] 12538 deploy HML',
            kind: 'task',
            status: 'task-in-progress',
            priority: 'normal',
            tags: [],
            session: 'paneAAAA'
          }
        ]
      }
    })
    const shown = callTool('todo_show', { ref: 'aorOz' })
    expect(shown).toMatchObject({
      structured: {
        projectName: null,
        todo: {
          status: 'task-in-progress',
          statuses: [
            'task-todo',
            'task-blocked',
            'task-in-progress',
            'task-validating',
            'paused',
            'done'
          ]
        }
      }
    })
  })

  it('refuses to take a task an open pane holds unless forced', () => {
    routes['todo/edit'](
      { ref: 'aorOz', session: 'current' },
      { callerSessionId: 'paneAAAAAAAAAAAAAAAAA' }
    )
    deps.sessions = { ...detachedSessionDirectory, isOpen: (id) => id === 'paneAAAAAAAAAAAAAAAAA' }
    const other = { callerSessionId: 'paneBBBBBBBBBBBBBBBBB' }
    expect(routes['todo/edit']({ ref: 'aorOz', session: 'current' }, other)).toEqual({
      ok: false,
      message:
        'A tarefa já é da sessão paneAAAA. Use --force para transferir, ou --clear-session antes.'
    })
    expect(
      routes['todo/edit']({ ref: 'aorOz', session: 'current', force: true }, other)
    ).toMatchObject({ ok: true })
    expect(store.getTodo('aorOzGxfwrTzc17cf9hp_')?.session?.id).toBe('paneBBBBBBBBBBBBBBBBB')
  })
})
