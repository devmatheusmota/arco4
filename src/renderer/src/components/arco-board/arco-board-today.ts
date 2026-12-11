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
 * his steps (the morning's plan, else the first few); an answer owed him long enough to chase. Out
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
/** The Today sections that open folded: nothing in them asks for a move today. */
export const FOLDED_BY_DEFAULT = new Set<ArcoTodayBucket>(['later', 'parked', 'paused'])
/** His steps when the morning planned no day: the first few, so a long list does not bury him. */
export const UNPLANNED_STEPS = 5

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
