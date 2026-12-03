import type { BoardProject, TodoItem } from '../../shared/arco-board/task-types'

export type Arco3ImportRecord = {
  at: number
  source: string
  /** Counts read from the Arco 3 file. */
  projects: number
  todos: number
  done: number
  /** What the import did to this board's tasks. */
  created: number
  updated: number
  unchanged: number
  skipped: number
  projectsCreated: number
  events: number
}

export type BoardMeta = {
  /** ADO org/project for bare ids (`--ado 22447`); Arco 3 kept them in Preferences. */
  adoDefaults?: { org?: string; project?: string }
  /** Where a task lands when neither `project` nor the caller's directory names one (Arco 3 rule). */
  activeProjectId?: string
  lastArco3Import?: Arco3ImportRecord
  /** Ids deleted on this board, so a later import does not bring them back. */
  tombstones?: string[]
}

export type BoardState = {
  projects: BoardProject[]
  todos: TodoItem[]
  meta: BoardMeta
}

export type JournalOp =
  | { op: 'todo'; todo: TodoItem; at: number }
  | { op: 'todo-del'; id: string }
  | { op: 'project'; project: BoardProject; at: number }
  | { op: 'project-del'; id: string }
  | { op: 'meta'; meta: BoardMeta }

export const SNAPSHOT_FORMAT = 1

export function emptyBoardState(): BoardState {
  return { projects: [], todos: [], meta: {} }
}

// Items are replaced, never mutated, so a cached string stays valid for its object.
const encoded = new WeakMap<TodoItem | BoardProject, string>()

function encodeItem(item: TodoItem | BoardProject): string {
  let text = encoded.get(item)
  if (text === undefined) {
    text = JSON.stringify(item)
    encoded.set(item, text)
  }
  return text
}

export function encodeItems(items: readonly (TodoItem | BoardProject)[]): string {
  return `[${items.map(encodeItem).join(',')}]`
}

export function encodeSnapshot(state: BoardState, seq: number): string {
  return (
    `{"format":${SNAPSHOT_FORMAT},"seq":${seq},"meta":${JSON.stringify(state.meta)},` +
    `"projects":${encodeItems(state.projects)},"todos":${encodeItems(state.todos)}}\n`
  )
}

export function decodeSnapshot(text: string): { state: BoardState; seq: number } {
  // board.json is written only by encodeSnapshot; the checks guard a hand-edited or truncated file.
  const raw: {
    format?: unknown
    seq?: unknown
    meta?: BoardMeta
    projects?: unknown
    todos?: unknown
  } = JSON.parse(text) ?? {}
  if (raw.format !== SNAPSHOT_FORMAT) {
    throw new Error(`unsupported board snapshot format: ${String(raw.format)}`)
  }
  return {
    state: {
      projects: Array.isArray(raw.projects) ? raw.projects : [],
      todos: Array.isArray(raw.todos) ? raw.todos : [],
      meta: raw.meta && typeof raw.meta === 'object' ? raw.meta : {}
    },
    seq: typeof raw.seq === 'number' ? raw.seq : 0
  }
}

export function encodeJournalLine(seq: number, op: JournalOp): string {
  if (op.op === 'todo') {
    return `{"seq":${seq},"op":"todo","at":${op.at},"todo":${encodeItem(op.todo)}}\n`
  }
  if (op.op === 'project') {
    return `{"seq":${seq},"op":"project","at":${op.at},"project":${encodeItem(op.project)}}\n`
  }
  return `${JSON.stringify({ seq, ...op })}\n`
}

function placeAt<T extends { id: string }>(items: T[], item: T, at: number): void {
  const current = items.findIndex((entry) => entry.id === item.id)
  if (current !== -1) {
    items.splice(current, 1)
  }
  items.splice(Math.max(0, Math.min(at, items.length)), 0, item)
}

function removeById<T extends { id: string }>(items: T[], id: string): void {
  const current = items.findIndex((entry) => entry.id === id)
  if (current !== -1) {
    items.splice(current, 1)
  }
}

/** Replays one journal entry onto a state being loaded (mutates in place). */
export function applyJournalOp(state: BoardState, op: JournalOp): void {
  switch (op.op) {
    case 'todo':
      placeAt(state.todos, op.todo, op.at)
      return
    case 'todo-del':
      removeById(state.todos, op.id)
      return
    case 'project':
      placeAt(state.projects, op.project, op.at)
      return
    case 'project-del':
      removeById(state.projects, op.id)
      return
    case 'meta':
      state.meta = op.meta
  }
}
