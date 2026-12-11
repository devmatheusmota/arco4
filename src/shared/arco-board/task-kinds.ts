import { isJsonRecord } from './json-record'
import type { TodoItem, TodoKind, TodoStatus, TodoWait } from './task-types'

type KindDefinition = {
  stages: TodoStatus[]
  /** Where "start working on it" lands: `in-progress` on any kind. */
  start: TodoStatus
  /** Where "hand it back" lands: `review` on any kind. */
  handoff: TodoStatus
}

export const TODO_KINDS: readonly TodoKind[] = [
  'review',
  'pr',
  'task',
  'refinement',
  'release',
  'investigation',
  'general'
]

const KINDS: Record<TodoKind, KindDefinition> = {
  review: {
    stages: ['review_pending', 'review_waiting_author', 'review_rereview'],
    start: 'review_pending',
    handoff: 'review_waiting_author'
  },
  pr: {
    stages: [
      'pr_draft',
      'pr_waiting_review',
      'pr_changes_requested',
      'pr_waiting_revote',
      'pr_approved',
      'pr_waiting_hml'
    ],
    start: 'pr_changes_requested',
    handoff: 'pr_waiting_review'
  },
  task: {
    stages: ['task_todo', 'task_blocked', 'task_in_progress', 'task_validating'],
    start: 'task_in_progress',
    handoff: 'task_validating'
  },
  refinement: {
    stages: [
      'refinement_waiting_pm',
      'refinement_ready',
      'refinement_in_progress',
      'refinement_waiting_decision'
    ],
    start: 'refinement_in_progress',
    handoff: 'refinement_waiting_decision'
  },
  release: {
    stages: [
      'release_scope_open',
      'release_assembling',
      'release_waiting_devops',
      'release_pipeline',
      'release_testing',
      'release_followup'
    ],
    start: 'release_assembling',
    handoff: 'release_testing'
  },
  investigation: {
    stages: [
      'investigation_open',
      'investigation_reply',
      'investigation_waiting_requester',
      'investigation_escalated'
    ],
    start: 'investigation_open',
    handoff: 'investigation_waiting_requester'
  },
  general: {
    stages: ['todo', 'in_progress', 'review'],
    start: 'in_progress',
    handoff: 'review'
  }
}

const SHARED: TodoStatus[] = ['paused', 'done']

/** Who moves next; only decides the board colour (Arco 3 todoKinds HOLDER). */
export type TodoHolder = 'me' | 'other' | 'machine'
const OTHER = new Set<TodoStatus>([
  'review',
  'review_waiting_author',
  'pr_waiting_review',
  'pr_waiting_revote',
  'task_blocked',
  'refinement_waiting_pm',
  'refinement_waiting_decision',
  'release_scope_open',
  'release_waiting_devops',
  'release_testing',
  'investigation_waiting_requester',
  'investigation_escalated'
])

export function todoHolder(status: TodoStatus): TodoHolder {
  if (status === 'release_pipeline') {
    return 'machine'
  }
  return OTHER.has(status) ? 'other' : 'me'
}

/** What a task's date means: in a wait, when to chase; paused, when it returns; nothing on his move. */
export type TodoDateRole = 'chase' | 'return'
export function todoDateRole(status: TodoStatus, wait?: TodoWait | null): TodoDateRole | null {
  if (status === 'paused') {
    return 'return'
  }
  if (wait) {
    return wait.on === 'answer' ? 'chase' : null
  }
  return todoHolder(status) === 'me' ? null : 'chase'
}

/** The stored wait, read defensively: board.json keeps tasks raw. */
export function todoWaitOf(todo: Pick<TodoItem, 'wait'>): TodoWait | null {
  const raw: unknown = todo.wait
  if (!isJsonRecord(raw)) {
    return null
  }
  const since = typeof raw.since === 'number' ? raw.since : 0
  if (raw.on === 'answer') {
    return { on: 'answer', since }
  }
  if (raw.on === 'item' && typeof raw.ref === 'string' && raw.ref.trim()) {
    return { on: 'item', ref: raw.ref.trim(), since }
  }
  if (raw.on === 'event' && typeof raw.what === 'string' && raw.what.trim()) {
    return { on: 'event', what: raw.what.trim(), since }
  }
  return null
}

/** Same wait whatever its start: rewriting it keeps the clock (the sync rewrites every run). */
export function sameWait(a: TodoWait | null, b: TodoWait | null): boolean {
  if (!a || !b || a.on !== b.on) {
    return false
  }
  if (a.on === 'item' && b.on === 'item') {
    return a.ref === b.ref
  }
  if (a.on === 'event' && b.on === 'event') {
    return a.what === b.what
  }
  return true
}

/** Every status any kind can hold, shared ones last: the `status` enum of the tools. */
export const ALL_TODO_STATUSES: readonly TodoStatus[] = [
  ...new Set([...TODO_KINDS.flatMap((kind) => KINDS[kind].stages), ...SHARED])
]
const STATUS_SET = new Set<string>(ALL_TODO_STATUSES)

export function isTodoStatus(value: unknown): value is TodoStatus {
  return typeof value === 'string' && STATUS_SET.has(value)
}

export function parseTodoKind(value: unknown): TodoKind | null {
  if (typeof value !== 'string') {
    return null
  }
  const kind = value.trim().toLowerCase()
  return TODO_KINDS.find((entry) => entry === kind) ?? null
}

export function normalizeTodoKind(value: unknown): TodoKind {
  return parseTodoKind(value) ?? 'general'
}

export function todoKindStatuses(kind: TodoKind): TodoStatus[] {
  return [...KINDS[kind].stages, ...SHARED]
}

export function todoKindInitialStatus(kind: TodoKind): TodoStatus {
  return KINDS[kind].stages[0]
}

export function statusBelongsToKind(status: TodoStatus, kind: TodoKind): boolean {
  return SHARED.includes(status) || KINDS[kind].stages.includes(status)
}

/** `todo`, `in_progress` and `review` mean first stage, start and hand-back of any kind. */
export function resolveTodoStatusForKind(status: TodoStatus, kind: TodoKind): TodoStatus | null {
  if (statusBelongsToKind(status, kind)) {
    return status
  }
  if (status === 'todo') {
    return todoKindInitialStatus(kind)
  }
  if (status === 'in_progress') {
    return KINDS[kind].start
  }
  if (status === 'review') {
    return KINDS[kind].handoff
  }
  return null
}

const STATUS_ALIASES: Record<string, TodoStatus> = {
  open: 'todo',
  backlog: 'todo',
  pending: 'todo',
  inprogress: 'in_progress',
  doing: 'in_progress',
  wip: 'in_progress',
  started: 'in_progress',
  code_review: 'review',
  cr: 'review',
  reviewing: 'review',
  parked: 'paused',
  complete: 'done',
  completed: 'done',
  finished: 'done'
}

/** Hyphens or underscores, plus the aliases agents type; null for a typo. */
export function parseTodoStatus(value: unknown): TodoStatus | null {
  if (typeof value !== 'string') {
    return null
  }
  const token = value.trim().toLowerCase().replace(/-/g, '_')
  if (isTodoStatus(token)) {
    return token
  }
  return STATUS_ALIASES[token] ?? null
}

/** The stored status read against the task's kind; a foreign status falls to the first stage. */
export function todoStatusOf(todo: Pick<TodoItem, 'status' | 'completed' | 'kind'>): TodoStatus {
  const kind = normalizeTodoKind(todo.kind)
  if (todo.completed) {
    return 'done'
  }
  const parsed = parseTodoStatus(todo.status)
  const resolved = parsed ? resolveTodoStatusForKind(parsed, kind) : null
  return resolved && resolved !== 'done' ? resolved : todoKindInitialStatus(kind)
}

export function hyphenated(status: string): string {
  return status.replace(/_/g, '-')
}

/** Statuses as the tools spell them, joined for a refusal: `a | b | c`. */
export function spelledStatuses(statuses: readonly string[]): string {
  return statuses.map(hyphenated).join(' | ')
}

// What the MCP server and the CLI print (Arco 3 electron/todo-kinds.cjs).
const hyphenStages = (kind: TodoKind): string[] => KINDS[kind].stages.map(hyphenated)
export const KIND_STATUSES_HYPHEN: Record<TodoKind, string[]> = {
  review: hyphenStages('review'),
  pr: hyphenStages('pr'),
  task: hyphenStages('task'),
  refinement: hyphenStages('refinement'),
  release: hyphenStages('release'),
  investigation: hyphenStages('investigation'),
  general: hyphenStages('general')
}
export const ALL_STATUSES_HYPHEN: readonly string[] = ALL_TODO_STATUSES.map(hyphenated)

export function kindOf(todo: { kind?: unknown } | null | undefined): TodoKind {
  const kind = String(todo?.kind ?? 'general')
  return TODO_KINDS.find((entry) => entry === kind) ?? 'general'
}

export function statusesOf(kind: TodoKind): string[] {
  return [...(KIND_STATUSES_HYPHEN[kind] ?? KIND_STATUSES_HYPHEN.general), 'paused', 'done']
}

/** Display status with hyphens; `completed` reads as done, a foreign stage as the first one. */
export function statusOf(todo: { completed?: unknown; status?: unknown; kind?: unknown }): string {
  if (todo?.completed) {
    return 'done'
  }
  const status = hyphenated(String(todo?.status ?? ''))
  const stages = KIND_STATUSES_HYPHEN[kindOf(todo)]
  return stages.includes(status) || status === 'paused' ? status : stages[0]
}
