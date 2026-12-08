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
  todoKindInitialStatus
} from '../../../../shared/arco-board/task-kinds'
import type { TodoItem, TodoKind, TodoStatus } from '../../../../shared/arco-board/task-types'

/**
 * Where an open task stands today: his front or his working stage; his move; waiting long enough to
 * chase; waiting within its time; set aside until resumed or its return date.
 */
export type ArcoTodayBucket = 'working' | 'ready' | 'chase' | 'waiting' | 'paused'
export const ARCO_TODAY_BUCKETS: readonly ArcoTodayBucket[] = [
  'working',
  'ready',
  'chase',
  'waiting',
  'paused'
]
/** The Today sections that open folded: nothing in them asks for a move today. */
export const FOLDED_BY_DEFAULT = new Set<ArcoTodayBucket>(['waiting', 'paused'])

/** What the rows need beyond the tasks: the history, the day, and which fronts are open. */
export type ArcoBoardContext = {
  stageSince: Readonly<Record<string, number>>
  today: DateKey
  frontOpen: (todo: TodoItem) => boolean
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
  if (todoHolder(status) !== 'me') {
    return followUpDueDate(since, todo.followUpAt) <= context.today ? 'chase' : 'waiting'
  }
  return context.frontOpen(todo) || isWorkingStage(status, kind) ? 'working' : 'ready'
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
