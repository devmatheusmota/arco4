import { isJsonRecord } from './json-record'
import { todoDateRole, todoStatusOf, todoWaitOf } from './task-kinds'
import type {
  TodoItem,
  TodoPriority,
  TodoSessionLink,
  TodoSessionOwner,
  TodoStatus
} from './task-types'

export const TODO_TITLE_MAX_LENGTH = 200
export const TODO_TAG_MAX_LENGTH = 24
export const TODO_TAGS_MAX = 6
/** Ceiling for notes: past it a write is refused, never clamped in silence. */
export const TODO_NOTES_MAX_LENGTH = 32_000
export const TODO_SESSIONS_MAX = 8
export const TODO_PRIORITIES: readonly TodoPriority[] = ['high', 'normal', 'low']
export const TODO_PERSON_MAX_LENGTH = 80
export const TODO_STEP_MAX_LENGTH = 200

export function normalizeTodoTitle(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, TODO_TITLE_MAX_LENGTH) : ''
}

export function normalizeTodoNotes(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }
  return value.replace(/\r\n/g, '\n').trim().slice(0, TODO_NOTES_MAX_LENGTH)
}

/** One line: whitespace runs fold to a space. */
export function normalizeTodoPerson(value: unknown): string {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, TODO_PERSON_MAX_LENGTH)
    : ''
}

export function normalizeTodoPriority(value: unknown): TodoPriority {
  return value === 'high' || value === 'low' ? value : 'normal'
}

/** Array or `,# ` separated string; letters, digits, `_` and `-` only, 24 chars, 6 tags. */
export function normalizeTodoTags(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,#\s]+/) : []
  const seen = new Set<string>()
  const tags: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue
    }
    const tag = item
      .trim()
      .replace(/^#+/, '')
      .replace(/[^\p{L}\p{N}_-]/gu, '')
      .slice(0, TODO_TAG_MAX_LENGTH)
      .toLowerCase()
    if (!tag || seen.has(tag)) {
      continue
    }
    seen.add(tag)
    tags.push(tag)
  }
  return tags.slice(0, TODO_TAGS_MAX)
}

/** Only the id is required: a link written after its pane closed carries nothing else. */
export function normalizeTodoSessionOwner(value: unknown): TodoSessionOwner | null {
  const raw = isJsonRecord(value) ? value : {}
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!id) {
    return null
  }
  const text = (input: unknown): string | undefined =>
    typeof input === 'string' && input.trim() ? input.trim().slice(0, 200) : undefined
  const projectId = text(raw.projectId)
  const agent = text(raw.agent)
  const name = text(raw.name)
  const cwd = text(raw.cwd)
  return {
    id,
    ...(projectId ? { projectId } : {}),
    ...(agent ? { agent } : {}),
    ...(name ? { name } : {}),
    ...(cwd ? { cwd } : {}),
    linkedAt: typeof raw.linkedAt === 'number' ? raw.linkedAt : 0
  }
}

/** One link per terminal, newest first, at most eight. */
export function normalizeTodoSessions(value: unknown): TodoSessionLink[] {
  if (!Array.isArray(value)) {
    return []
  }
  const seen = new Set<string>()
  const links: TodoSessionLink[] = []
  for (const item of value) {
    const terminalId = typeof item?.terminalId === 'string' ? item.terminalId : ''
    const projectId = typeof item?.projectId === 'string' ? item.projectId : ''
    const agent = typeof item?.agent === 'string' ? item.agent : ''
    if (!terminalId || !projectId || !agent || seen.has(terminalId)) {
      continue
    }
    seen.add(terminalId)
    const startedAt = typeof item?.startedAt === 'number' ? item.startedAt : 0
    links.push({ terminalId, projectId, agent, startedAt })
  }
  return links.sort((a, b) => b.startedAt - a.startedAt).slice(0, TODO_SESSIONS_MAX)
}

/**
 * `completed` mirrors `done`; leaving done drops completedAt, entering keeps an existing one. The date
 * survives only a move that keeps its meaning (wait to wait, paused to paused): a chase date belonged
 * to the wait that ended, a return date to the pause.
 */
export function applyTodoStatus(todo: TodoItem, status: TodoStatus, now = Date.now()): TodoItem {
  const next: TodoItem = { ...todo, status, completed: status === 'done' }
  if (next.completed) {
    next.completedAt = todo.completedAt ?? now
  } else {
    delete next.completedAt
  }
  const wait = todoWaitOf(todo)
  const role = todoDateRole(status, wait)
  if (!role || role !== todoDateRole(todoStatusOf(todo), wait)) {
    delete next.followUpAt
  }
  return next
}

/** One line, like the person. */
export function normalizeTodoStep(value: unknown): string {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, TODO_STEP_MAX_LENGTH)
    : ''
}

/** Finished tasks sink to the bottom; reopened ones return just above the finished block. */
export function placeTodoInList(items: readonly TodoItem[], changed: TodoItem): TodoItem[] {
  const remaining = items.filter((item) => item.id !== changed.id)
  if (changed.completed) {
    return [...remaining, changed]
  }
  const firstCompleted = remaining.findIndex((item) => item.completed)
  const insertAt = firstCompleted === -1 ? remaining.length : firstCompleted
  return [...remaining.slice(0, insertAt), changed, ...remaining.slice(insertAt)]
}

/** Index a new open task takes: just above the first finished one. */
export function openTaskInsertIndex(items: readonly TodoItem[]): number {
  const firstCompleted = items.findIndex((item) => item.completed)
  return firstCompleted === -1 ? items.length : firstCompleted
}
