import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { importArco3Profile } from './arco3-profile-import'
import { BoardStore } from './board-store'

// Anonymized from the real Arco 3 projects.json: same keys, key order and value shapes.
const PROJECT_A = 'pRjAaaaaaaaaaaaaaaaaa'
const PROJECT_B = 'pRjBbbbbbbbbbbbbbbbbb'
const OPEN_PR = {
  id: 'aorOzGxfwrTzc17cf9hp_',
  title: '[MEU PR] 12538 assunto',
  completed: false,
  tags: ['pr'],
  priority: 'high',
  kind: 'pr',
  status: 'pr_waiting_hml',
  createdAt: 1796058189243,
  projectId: PROJECT_A,
  notes: 'linha 1\n\n<!-- handoff:inicio -->\nestado\n<!-- handoff:fim -->',
  sessions: [
    { terminalId: 'paneAAAAAAAAAAAAAAAAA', projectId: PROJECT_A, agent: 'claude', startedAt: 1 }
  ],
  session: {
    id: 'paneAAAAAAAAAAAAAAAAA',
    projectId: PROJECT_A,
    agent: 'claude',
    name: 'deploy HML !12538',
    cwd: '/abs/api',
    linkedAt: 1796238659943
  },
  adoRef: {
    org: 'org',
    project: 'Plataforma ACME',
    workItemId: 25406,
    prs: [{ id: 12538, repository: 'API', project: 'API' }]
  }
}
const OPEN_GENERAL = {
  id: 'Pj2Gd-1Hs59IUhlLSBw3e',
  title: 'sem tipo',
  completed: false,
  tags: [],
  priority: 'normal',
  status: 'todo',
  createdAt: 1791576327858
}
const DONE_REVIEW = {
  id: 'AFKA_jUc5TGaCpqFhCNSp',
  title: '[REVIEW] 11181',
  completed: true,
  tags: ['review'],
  priority: 'normal',
  kind: 'review',
  status: 'done',
  createdAt: 1791576339230,
  projectId: PROJECT_B,
  completedAt: 1791576400000,
  adoRef: { org: 'org', project: 'API', workItemId: 0, prs: [{ id: 11181, repository: 'API' }] }
}
const SOURCE = {
  version: 13,
  projectOrder: [PROJECT_A, PROJECT_B],
  projects: [
    {
      id: PROJECT_A,
      name: 'API',
      mode: 'standard',
      color: '#ef4444',
      defaultCwd: '/abs/api',
      terminals: [],
      collapsed: false,
      createdAt: 10
    },
    {
      id: PROJECT_B,
      name: 'WEB',
      mode: 'standard',
      defaultCwd: '/abs/web',
      terminals: [],
      collapsed: false,
      createdAt: 20,
      archived: true
    }
  ],
  todos: [OPEN_PR, OPEN_GENERAL, DONE_REVIEW, { title: 'no id' }],
  preferences: { adoOrg: '', adoProject: '' }
}
const EVENTS = [
  { id: OPEN_GENERAL.id, from: null, to: 'todo', kind: 'general', at: 1, source: 'cli' },
  { id: DONE_REVIEW.id, from: 'review_pending', to: 'done', kind: 'review', at: 2, source: 'ui' }
]

describe('importArco3Profile', () => {
  let root: string
  let sourceFile: string
  let boardDir: string
  const stores: BoardStore[] = []
  const open = async (): Promise<BoardStore> => {
    const store = await BoardStore.open(boardDir)
    stores.push(store)
    return store
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'arco-board-import-'))
    mkdirSync(join(root, 'arco3'))
    sourceFile = join(root, 'arco3', 'projects.json')
    writeFileSync(sourceFile, JSON.stringify(SOURCE))
    writeFileSync(
      join(root, 'arco3', 'todo-events.jsonl'),
      `${EVENTS.map((event) => JSON.stringify(event)).join('\n')}\n`
    )
    boardDir = join(root, 'board')
  })

  afterEach(async () => {
    await Promise.all(stores.splice(0).map((store) => store.close()))
    rmSync(root, { recursive: true, force: true })
  })

  it('keeps ids, order, status, notes, sessions and adoRef byte for byte, and survives a reopen', async () => {
    const store = await open()
    const record = await importArco3Profile(store, { sourceFile })
    expect(record).toMatchObject({
      todos: 4,
      done: 1,
      created: 3,
      skipped: 1,
      projects: 2,
      events: 2
    })
    const expected = [OPEN_PR, OPEN_GENERAL, DONE_REVIEW]
    expect(JSON.stringify(store.todos)).toBe(JSON.stringify(expected))
    expect(store.todos.map((todo) => todo.id.slice(0, 8))).toEqual([
      'aorOzGxf',
      'Pj2Gd-1H',
      'AFKA_jUc'
    ])
    expect(store.projects).toEqual([
      { id: PROJECT_A, name: 'API', defaultCwd: '/abs/api', createdAt: 10, color: '#ef4444' },
      { id: PROJECT_B, name: 'WEB', defaultCwd: '/abs/web', createdAt: 20, archived: true }
    ])
    const reopened = await BoardStore.open(boardDir)
    stores.push(reopened)
    expect(JSON.stringify(reopened.todos)).toBe(JSON.stringify(expected))
    expect(await reopened.events.readAll()).toEqual(EVENTS)
    expect(readFileSync(sourceFile, 'utf8')).toBe(JSON.stringify(SOURCE))
  })

  it('creates nothing on a second run and leaves a task deleted here deleted', async () => {
    const store = await open()
    await importArco3Profile(store, { sourceFile })
    store.updateTodo(OPEN_PR.id, (todo) => ({ ...todo, title: 'editado no Arco 4' }))
    store.deleteTodo(OPEN_GENERAL.id)
    const again = await importArco3Profile(store, { sourceFile })
    expect(again).toMatchObject({ created: 0, unchanged: 2, skipped: 2, events: 0 })
    expect(store.todos.map((todo) => todo.id)).toEqual([OPEN_PR.id, DONE_REVIEW.id])
    expect(store.getTodo(OPEN_PR.id)?.title).toBe('editado no Arco 4')
    expect(await store.events.readAll()).toHaveLength(2)
  })

  it('overwrite replaces edited tasks in place and brings a deleted one back', async () => {
    const store = await open()
    await importArco3Profile(store, { sourceFile })
    store.updateTodo(OPEN_PR.id, (todo) => ({ ...todo, title: 'editado no Arco 4' }))
    store.deleteTodo(OPEN_GENERAL.id)
    const forced = await importArco3Profile(store, { sourceFile, overwrite: true })
    expect(forced).toMatchObject({ created: 1, updated: 2 })
    expect(store.getTodo(OPEN_PR.id)?.title).toBe(OPEN_PR.title)
    expect(store.todos.map((todo) => todo.id)).toEqual([
      OPEN_PR.id,
      OPEN_GENERAL.id,
      DONE_REVIEW.id
    ])
    expect(store.meta.tombstones).toBeUndefined()
  })
})
