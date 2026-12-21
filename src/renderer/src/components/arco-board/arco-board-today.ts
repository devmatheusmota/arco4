// Today's sections: where an open task stands on the day, from its stage, its wait and its front.
import {
  followUpDueDate,
  localDateKey,
  parseDateKey,
  type DateKey
} from '../../../../shared/arco-board/business-days'
import {
  resolveTodoStatusForKind,
  todoHolder,
  todoKindInitialStatus,
  todoWaitOf
} from '../../../../shared/arco-board/task-kinds'
import type {
  TodoItem,
  TodoKind,
  TodoStatus,
  TodoWait
} from '../../../../shared/arco-board/task-types'

/**
 * Where an open task stands today. The day holds only what has a move of his: due today; his front;
 * his steps (the morning's plan, else all of them); an answer owed him long enough to chase. Out
 * of the day: the rest of his own (later), what waits on someone or something (parked), and what he
 * set aside (paused).
 */
export type ArcoTodayBucket = 'now' | 'working' | 'ready' | 'chase' | 'later' | 'parked' | 'paused'
export const ARCO_TODAY_BUCKETS: readonly ArcoTodayBucket[] = [
  'now',
  'working',
  'ready',
  'chase',
  'later',
  'parked',
  'paused'
]

/** What he sees of the buckets: his move, someone else's, or neither for now. */
export type ArcoDaySection = 'yours' | 'waiting' | 'aside'
export const ARCO_DAY_SECTIONS: readonly ArcoDaySection[] = ['yours', 'waiting', 'aside']
export const SECTION_OF_BUCKET: Record<ArcoTodayBucket, ArcoDaySection> = {
  now: 'yours',
  working: 'yours',
  ready: 'yours',
  chase: 'yours',
  parked: 'waiting',
  later: 'aside',
  paused: 'aside'
}

/** What the rows need beyond the tasks: the history, the day, which fronts are open, closed tasks. */
export type ArcoBoardContext = {
  stageSince: Readonly<Record<string, number>>
  today: DateKey
  frontOpen: (todo: TodoItem) => boolean
  /** A board task that finished or left the board: what waited on it moves again. */
  itemDone: (ref: string) => boolean
}

/** The wait still holding the task; a wait on a board task that closed holds nothing. */
export function activeWait(
  todo: TodoItem,
  context: Pick<ArcoBoardContext, 'itemDone'>
): TodoWait | null {
  const wait = todoWaitOf(todo)
  if (wait?.on === 'item' && !/^[#!]/.test(wait.ref) && context.itemDone(wait.ref)) {
    return null
  }
  return wait
}

/** The title without its `[BALDE]`: the board shows the kind in a column of its own. */
export function arcoDisplayTitle(title: string): string {
  return title.replace(/^\s*\[[^\]]{1,24}\]\s*/, '') || title
}

/**
 * The name every row shows: what the task is about, without the PR number its chip already carries
 * and opening with a capital, unless it opens with an identifier.
 */
export function arcoTaskSubject(todo: Pick<TodoItem, 'title' | 'adoRef'>): string {
  const title = arcoDisplayTitle(todo.title)
  const numbered = /^(?:PR\s+)?[#!]?(\d{3,})\s+(?=\S)/i.exec(title)
  const onChip = numbered && todo.adoRef?.prs?.some((pr) => String(pr.id) === numbered[1])
  const subject = onChip ? title.slice(numbered[0].length) : title
  return /^\p{Ll}[\p{L}-]*(?=[\s,:]|$)/u.test(subject)
    ? subject.charAt(0).toLocaleUpperCase() + subject.slice(1)
    : subject
}

/** The kind's own working stage, when it is not also its first one (a review starts at "to review"). */
function isWorkingStage(status: TodoStatus, kind: TodoKind): boolean {
  const start = resolveTodoStatusForKind('in_progress', kind)
  return status === start && start !== todoKindInitialStatus(kind)
}

/**
 * A wait the task names decides it: only an owed answer, from someone named, is ever chased. A task
 * without one falls back to its stage, as before the wait existed; a stage wait with nobody named
 * has no one to chase either. `ready` may still move to `later` against the day's plan.
 */
export function arcoTodayBucket(
  todo: TodoItem,
  status: TodoStatus,
  kind: TodoKind,
  since: number,
  context: ArcoBoardContext
): ArcoTodayBucket {
  if (status === 'paused') {
    const back = parseDateKey(todo.followUpAt)
    if (!back || back > context.today) {
      return 'paused'
    }
  }
  const wait = activeWait(todo, context)
  const stored = todoWaitOf(todo)
  if (wait) {
    return wait.on === 'answer' && todo.person && arcoChaseDue(todo, since) <= context.today
      ? 'chase'
      : 'parked'
  }
  if (!stored && status !== 'paused' && todoHolder(status) !== 'me') {
    return todo.person && arcoChaseDue(todo, since) <= context.today ? 'chase' : 'parked'
  }
  const due = parseDateKey(todo.dueAt)
  if (due && due <= context.today) {
    return 'now'
  }
  return context.frontOpen(todo) || isWorkingStage(status, kind) ? 'working' : 'ready'
}

/** The day an owed answer, or a stage wait, is due a chase: from when the wait began. */
export function arcoChaseDue(todo: TodoItem, stageSince: number): DateKey {
  const wait = todoWaitOf(todo)
  return followUpDueDate(
    wait?.on === 'answer' && wait.since > 0 ? wait.since : stageSince,
    todo.followUpAt
  )
}

/** Whole calendar days between two local dates (`b` after `a` is positive). */
export function daysBetween(a: DateKey, b: DateKey): number {
  const toUtc = (key: DateKey) => {
    const [year, month, day] = key.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000)
}

export function dayOf(at: number): DateKey {
  return localDateKey(new Date(at))
}
