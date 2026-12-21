// What a task asks for (its move) and what its button does, each decided here and nowhere else.
import { todoHolder } from '../../../../shared/arco-board/task-kinds'
import type { TodoItem, TodoKind, TodoStatus } from '../../../../shared/arco-board/task-types'
import type { ArcoTodayBucket } from './arco-board-today'

export type ArcoMove =
  | 'review'
  | 'reviewAgain'
  | 'finishPr'
  | 'fixPr'
  | 'completePr'
  | 'shipToStaging'
  | 'do'
  | 'validate'
  | 'refine'
  | 'writeSpec'
  | 'breakDown'
  | 'buildRelease'
  | 'watchPipeline'
  | 'closeRelease'
  | 'investigate'
  | 'reply'
  | 'chase'
  | 'waitAuthor'
  | 'waitReview'
  | 'waitPm'
  | 'waitDecision'
  | 'waitScope'
  | 'waitDevops'
  | 'waitTesting'
  | 'waitRequester'
  | 'waitEscalation'
  | 'waitUnblock'

const STAGE_MOVES: Partial<Record<TodoStatus, ArcoMove>> = {
  review: 'waitReview',
  review_waiting_author: 'waitAuthor',
  review_rereview: 'reviewAgain',
  pr_waiting_review: 'waitReview',
  pr_changes_requested: 'fixPr',
  pr_waiting_revote: 'waitReview',
  pr_approved: 'completePr',
  pr_waiting_hml: 'shipToStaging',
  task_blocked: 'waitUnblock',
  task_validating: 'validate',
  refinement_waiting_pm: 'waitPm',
  refinement_waiting_decision: 'waitDecision',
  release_scope_open: 'waitScope',
  release_waiting_devops: 'waitDevops',
  release_pipeline: 'watchPipeline',
  release_testing: 'waitTesting',
  release_followup: 'closeRelease',
  investigation_reply: 'reply',
  investigation_waiting_requester: 'waitRequester',
  investigation_escalated: 'waitEscalation'
}

const KIND_MOVES: Record<TodoKind, ArcoMove> = {
  review: 'review',
  pr: 'finishPr',
  task: 'do',
  refinement: 'refine',
  release: 'buildRelease',
  investigation: 'investigate',
  general: 'do'
}

/** The three refinement jobs share a kind; only the title's `[BALDE]` tells them apart. */
function refinementMove(title: string): ArcoMove {
  const word = /^\s*\[([^\]]+)\]/.exec(title)?.[1]?.trim().toUpperCase()
  return word === 'SPEC' ? 'writeSpec' : word === 'TASKS' ? 'breakDown' : 'refine'
}

/** One verb per stage, so equal work reads equal whatever words the task was written with. */
export function arcoTaskMove(
  todo: Pick<TodoItem, 'title'>,
  kind: TodoKind,
  status: TodoStatus,
  bucket: ArcoTodayBucket | null
): ArcoMove {
  if (bucket === 'chase') {
    return 'chase'
  }
  if (bucket === 'parked' && todoHolder(status) === 'me') {
    return 'waitUnblock'
  }
  return (
    STAGE_MOVES[status] ?? (kind === 'refinement' ? refinementMove(todo.title) : KIND_MOVES[kind])
  )
}

export type ArcoTaskButton = 'go' | 'resume' | 'start' | 'chase'

const STARTED_STAGES = new Set<TodoStatus>([
  'in_progress',
  'task_in_progress',
  'task_validating',
  'refinement_in_progress',
  'investigation_reply'
])

/**
 * Read from the front and the work already done, never from the section: a task due today with its
 * front open used to offer Start, which main refuses.
 */
export function arcoTaskButton(
  todo: Pick<TodoItem, 'session' | 'sessions'>,
  status: TodoStatus,
  bucket: ArcoTodayBucket | null,
  frontOpen: boolean
): ArcoTaskButton | null {
  if (!bucket) {
    return null
  }
  if (bucket === 'chase') {
    return 'chase'
  }
  if (frontOpen) {
    return 'go'
  }
  if (bucket === 'parked') {
    return null
  }
  const started = Boolean(todo.session || todo.sessions?.length) || STARTED_STAGES.has(status)
  return started ? 'resume' : 'start'
}
