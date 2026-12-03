// Read-only import of the Arco 3 default profile: projects, every task (done included), status history.
// Policy: an import only creates what this board lacks. A task already here stays as it is, and so
// does one deleted here (tombstoned). `overwrite: true` re-imports on top: Arco 3's copy replaces
// the task in place and a tombstoned one comes back. Nothing is ever written under the Arco 3 dir.
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { normalizeTodoKind, todoKindInitialStatus } from '../../shared/arco-board/task-kinds'
import { openTaskInsertIndex } from '../../shared/arco-board/task-normalization'
import type { BoardProject, TodoItem } from '../../shared/arco-board/task-types'
import { readTextIfPresent } from './board-file-io'
import type { Arco3ImportRecord, BoardState } from './board-snapshot-codec'
import type { BoardStore } from './board-store'
import { parseTodoEvents, TODO_EVENTS_FILE, todoEventKey } from './todo-events-log'

export type Arco3ImportOptions = {
  sourceFile?: string
  overwrite?: boolean
}

export function defaultArco3ProfileFile(
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir()
): string {
  const dataHome = env.XDG_DATA_HOME?.trim() || join(home, '.local', 'share')
  return join(dataHome, 'com.mota.arco', 'profiles', 'default', 'projects.json')
}

const TODO_FIELDS = new Set([
  'id',
  'title',
  'completed',
  'tags',
  'priority',
  'kind',
  'status',
  'createdAt',
  'completedAt',
  'projectId',
  'notes',
  'session',
  'sessions',
  'adoRef'
])

/** Keeps the task's own fields verbatim and in their order; fills only what a reader needs. */
export function importedTodo(source: unknown): TodoItem | null {
  if (!isJsonRecord(source)) {
    return null
  }
  if (typeof source.id !== 'string' || !source.id.trim() || typeof source.title !== 'string') {
    return null
  }
  const todo: Record<string, unknown> = {}
  for (const key of Object.keys(source)) {
    if (TODO_FIELDS.has(key) && source[key] !== undefined) {
      todo[key] = source[key]
    }
  }
  if (typeof todo.completed !== 'boolean') {
    todo.completed = todo.status === 'done'
  }
  if (!Array.isArray(todo.tags)) {
    todo.tags = []
  }
  if (typeof todo.priority !== 'string') {
    todo.priority = 'normal'
  }
  if (typeof todo.status !== 'string') {
    todo.status = todo.completed ? 'done' : todoKindInitialStatus(normalizeTodoKind(todo.kind))
  }
  if (typeof todo.createdAt !== 'number') {
    todo.createdAt = 0
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: id and title are checked and every required field is filled above; the rest are Arco 3's own TodoItem fields, copied verbatim.
  return todo as TodoItem
}

export function importedProject(source: unknown, now: number): BoardProject | null {
  if (!isJsonRecord(source)) {
    return null
  }
  if (typeof source.id !== 'string' || !source.id || typeof source.name !== 'string') {
    return null
  }
  const cwd = typeof source.defaultCwd === 'string' ? source.defaultCwd.trim() : ''
  return {
    id: source.id,
    name: source.name,
    defaultCwd: cwd || null,
    createdAt: typeof source.createdAt === 'number' ? source.createdAt : now,
    ...(source.archived === true ? { archived: true } : {}),
    ...(typeof source.color === 'string' ? { color: source.color } : {})
  }
}

function mergeProjects(
  current: readonly BoardProject[],
  incoming: BoardProject[],
  overwrite: boolean
) {
  const projects = [...current]
  let created = 0
  for (const project of incoming) {
    const index = projects.findIndex((entry) => entry.id === project.id)
    if (index === -1) {
      projects.push(project)
      created += 1
    } else if (overwrite) {
      const orcaRepoId = projects[index].orcaRepoId
      projects[index] = { ...project, ...(orcaRepoId ? { orcaRepoId } : {}) }
    }
  }
  return { projects, created }
}

function mergeTodos(
  current: readonly TodoItem[],
  incoming: TodoItem[],
  tombstones: ReadonlySet<string>,
  overwrite: boolean
) {
  const counts = { created: 0, updated: 0, unchanged: 0, skipped: 0 }
  const todos = [...current]
  const indexById = new Map(todos.map((todo, index) => [todo.id, index]))
  const startEmpty = todos.length === 0
  for (const todo of incoming) {
    const index = indexById.get(todo.id)
    if (index !== undefined) {
      if (overwrite) {
        todos[index] = todo
        counts.updated += 1
      } else {
        counts.unchanged += 1
      }
      continue
    }
    if (tombstones.has(todo.id) && !overwrite) {
      counts.skipped += 1
      continue
    }
    if (startEmpty || todo.completed) {
      todos.push(todo)
    } else {
      todos.splice(openTaskInsertIndex(todos), 0, todo)
      indexById.clear()
      todos.forEach((entry, position) => indexById.set(entry.id, position))
    }
    indexById.set(todo.id, todos.indexOf(todo))
    counts.created += 1
  }
  return { todos, counts }
}

function adoDefaultsFrom(preferences: Record<string, unknown> | undefined) {
  const org = typeof preferences?.adoOrg === 'string' ? preferences.adoOrg.trim() : ''
  const project = typeof preferences?.adoProject === 'string' ? preferences.adoProject.trim() : ''
  return org || project ? { ...(org ? { org } : {}), ...(project ? { project } : {}) } : undefined
}

export async function importArco3Profile(
  store: BoardStore,
  options: Arco3ImportOptions = {}
): Promise<Arco3ImportRecord> {
  const source = options.sourceFile ?? defaultArco3ProfileFile()
  const overwrite = options.overwrite === true
  const file: unknown = JSON.parse(await readFile(source, 'utf8'))
  if (!isJsonRecord(file)) {
    throw new Error(`${source} não é um projects.json do Arco 3`)
  }
  const sourceEvents = parseTodoEvents(
    (await readTextIfPresent(join(dirname(source), TODO_EVENTS_FILE))) ?? ''
  )
  const known = new Set((await store.events.readAll()).map(todoEventKey))
  const now = Date.now()
  const rawTodos = Array.isArray(file.todos) ? file.todos : []
  const incomingTodos = rawTodos.map(importedTodo)
  const invalid = incomingTodos.filter((todo) => todo === null).length
  const validTodos = incomingTodos.filter((todo): todo is TodoItem => todo !== null)
  const incomingProjects = (Array.isArray(file.projects) ? file.projects : [])
    .map((project) => importedProject(project, now))
    .filter((project): project is BoardProject => project !== null)

  await store.whenIdle()
  const meta = store.meta
  const tombstones = new Set(meta.tombstones ?? [])
  const merged = mergeTodos(store.todos, validTodos, tombstones, overwrite)
  const { projects, created: projectsCreated } = mergeProjects(
    store.projects,
    incomingProjects,
    overwrite
  )
  const missingEvents = sourceEvents.filter((event) => !known.has(todoEventKey(event)))
  const record: Arco3ImportRecord = {
    at: now,
    source,
    projects: incomingProjects.length,
    todos: rawTodos.length,
    done: validTodos.filter((todo) => todo.completed).length,
    ...merged.counts,
    skipped: merged.counts.skipped + invalid,
    projectsCreated,
    events: missingEvents.length
  }
  const remainingTombstones = overwrite
    ? [...tombstones].filter((id) => !validTodos.some((todo) => todo.id === id))
    : [...tombstones]
  const adoDefaults =
    meta.adoDefaults ??
    adoDefaultsFrom(isJsonRecord(file.preferences) ? file.preferences : undefined)
  const activeProjectId =
    meta.activeProjectId ??
    (typeof file.activeProjectId === 'string' ? file.activeProjectId : undefined)
  const next: BoardState = {
    projects,
    todos: merged.todos,
    meta: {
      ...meta,
      ...(adoDefaults ? { adoDefaults } : {}),
      ...(activeProjectId ? { activeProjectId } : {}),
      lastArco3Import: record,
      ...(remainingTombstones.length > 0 ? { tombstones: remainingTombstones } : {})
    }
  }
  if (remainingTombstones.length === 0) {
    delete next.meta.tombstones
  }
  store.events.append(missingEvents)
  await store.replaceAll(next)
  return record
}
