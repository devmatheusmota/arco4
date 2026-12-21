import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import type { useTranslate } from '@/i18n/use-translate'
import type { ArcoMove } from './arco-board-task-move'
import type { TodoKind, TodoPriority, TodoStatus } from '../../../../shared/arco-board/task-types'

const stageLabels = createLocalizedCatalog((): Record<TodoStatus, string> => ({
  todo: translate('arcoBoard.stage.todo', 'To do'),
  in_progress: translate('arcoBoard.stage.in_progress', 'In progress'),
  review: translate('arcoBoard.stage.review', 'In review'),
  paused: translate('arcoBoard.stage.paused', 'Paused'),
  done: translate('arcoBoard.stage.done', 'Done'),
  review_pending: translate('arcoBoard.stage.review_pending', 'To review'),
  review_waiting_author: translate('arcoBoard.stage.review_waiting_author', 'Waiting on author'),
  review_rereview: translate('arcoBoard.stage.review_rereview', 'Re-review'),
  pr_draft: translate('arcoBoard.stage.pr_draft', 'Draft'),
  pr_waiting_review: translate('arcoBoard.stage.pr_waiting_review', 'Waiting on review'),
  pr_changes_requested: translate('arcoBoard.stage.pr_changes_requested', 'Changes requested'),
  pr_waiting_revote: translate('arcoBoard.stage.pr_waiting_revote', 'Waiting on re-vote'),
  pr_approved: translate('arcoBoard.stage.pr_approved', 'Approved, complete it'),
  pr_waiting_hml: translate('arcoBoard.stage.pr_waiting_hml', 'Merged, ship to staging'),
  task_todo: translate('arcoBoard.stage.task_todo', 'To do'),
  task_blocked: translate('arcoBoard.stage.task_blocked', 'Blocked'),
  task_in_progress: translate('arcoBoard.stage.task_in_progress', 'In progress'),
  task_validating: translate('arcoBoard.stage.task_validating', 'Validate'),
  refinement_waiting_pm: translate('arcoBoard.stage.refinement_waiting_pm', 'Waiting on PM'),
  refinement_ready: translate('arcoBoard.stage.refinement_ready', 'Ready to refine'),
  refinement_in_progress: translate('arcoBoard.stage.refinement_in_progress', 'Refining'),
  refinement_waiting_decision: translate(
    'arcoBoard.stage.refinement_waiting_decision',
    'Waiting on a decision'
  ),
  release_scope_open: translate('arcoBoard.stage.release_scope_open', 'Scope open'),
  release_assembling: translate('arcoBoard.stage.release_assembling', 'Assembling'),
  release_waiting_devops: translate('arcoBoard.stage.release_waiting_devops', 'Waiting on DevOps'),
  release_pipeline: translate('arcoBoard.stage.release_pipeline', 'Pipeline running'),
  release_testing: translate('arcoBoard.stage.release_testing', 'Testing'),
  release_followup: translate('arcoBoard.stage.release_followup', 'Post-deploy'),
  investigation_open: translate('arcoBoard.stage.investigation_open', 'Investigating'),
  investigation_reply: translate('arcoBoard.stage.investigation_reply', 'Reply to requester'),
  investigation_waiting_requester: translate(
    'arcoBoard.stage.investigation_waiting_requester',
    'Waiting on requester'
  ),
  investigation_escalated: translate('arcoBoard.stage.investigation_escalated', 'Escalated')
}))

const kindLabels = createLocalizedCatalog((): Record<TodoKind, string> => ({
  review: translate('arcoBoard.kind.review', 'Review'),
  pr: translate('arcoBoard.kind.pr', 'My PR'),
  task: translate('arcoBoard.kind.task', 'Task'),
  refinement: translate('arcoBoard.kind.refinement', 'Refinement'),
  release: translate('arcoBoard.kind.release', 'Release'),
  investigation: translate('arcoBoard.kind.investigation', 'Investigation'),
  general: translate('arcoBoard.kind.general', 'General')
}))

/** Takes `t`, so rows already on screen change with the language. */
export function arcoMoveLabels(t: ReturnType<typeof useTranslate>): Record<ArcoMove, string> {
  return {
    review: t('arcoBoard.move.review', 'Review'),
    reviewAgain: t('arcoBoard.move.reviewAgain', 'Review again'),
    finishPr: t('arcoBoard.move.finishPr', 'Finish PR'),
    fixPr: t('arcoBoard.move.fixPr', 'Fix PR'),
    completePr: t('arcoBoard.move.completePr', 'Complete PR'),
    shipToStaging: t('arcoBoard.move.shipToStaging', 'Ship to staging'),
    do: t('arcoBoard.move.do', 'Do'),
    validate: t('arcoBoard.move.validate', 'Validate'),
    refine: t('arcoBoard.move.refine', 'Refine card'),
    writeSpec: t('arcoBoard.move.writeSpec', 'Write spec'),
    breakDown: t('arcoBoard.move.breakDown', 'Break into tasks'),
    buildRelease: t('arcoBoard.move.buildRelease', 'Build release'),
    watchPipeline: t('arcoBoard.move.watchPipeline', 'Watch pipeline'),
    closeRelease: t('arcoBoard.move.closeRelease', 'Close release'),
    investigate: t('arcoBoard.move.investigate', 'Investigate'),
    reply: t('arcoBoard.move.reply', 'Reply'),
    chase: t('arcoBoard.move.chase', 'Chase'),
    waitAuthor: t('arcoBoard.move.waitAuthor', 'Wait for author'),
    waitReview: t('arcoBoard.move.waitReview', 'Wait for review'),
    waitPm: t('arcoBoard.move.waitPm', 'Wait for PM'),
    waitDecision: t('arcoBoard.move.waitDecision', 'Wait for decision'),
    waitScope: t('arcoBoard.move.waitScope', 'Wait for scope'),
    waitDevops: t('arcoBoard.move.waitDevops', 'Wait for DevOps'),
    waitTesting: t('arcoBoard.move.waitTesting', 'Wait for testing'),
    waitRequester: t('arcoBoard.move.waitRequester', 'Wait for requester'),
    waitEscalation: t('arcoBoard.move.waitEscalation', 'Wait for escalation'),
    waitUnblock: t('arcoBoard.move.waitUnblock', 'Wait to unblock')
  }
}

const priorityLabels = createLocalizedCatalog((): Record<TodoPriority, string> => ({
  high: translate('arcoBoard.priority.high', 'High'),
  normal: translate('arcoBoard.priority.normal', 'Normal'),
  low: translate('arcoBoard.priority.low', 'Low')
}))

export function arcoStageLabel(status: TodoStatus): string {
  return stageLabels()[status]
}

export function arcoKindLabel(kind: TodoKind): string {
  return kindLabels()[kind]
}

export function arcoPriorityLabel(priority: TodoPriority): string {
  return priorityLabels()[priority]
}
