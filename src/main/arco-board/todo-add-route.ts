// `todo` route (`orca todo add`, the board page): Arco 3 handleTodo, checked whole before the one write.
import { normalizeAdoRef } from '../../shared/arco-board/ado-ref'
import { todoKindInitialStatus } from '../../shared/arco-board/task-kinds'
import {
  normalizeTodoNotes,
  normalizeTodoPerson,
  normalizeTodoPriority,
  normalizeTodoStep,
  normalizeTodoTags,
  normalizeTodoTitle
} from '../../shared/arco-board/task-normalization'
import type {
  TodoEventSource,
  TodoItem,
  TodoSessionOwner
} from '../../shared/arco-board/task-types'
import { parsePaneKey } from '../../shared/workspace-layout/stable-pane-id'
import { findProject, projectOwningCwd } from './board-project-resolution'
import type { BoardSessionDirectory } from './board-session-directory'
import type { ApprovalQueue } from './approval-queue'
import type { AdoPrPaneWatches } from './ado-pr-pane-watches'
import type { BoardStore } from './board-store'
import { reviewDuplicateProblem } from './review-duplicate'
import {
  adoRefChoice,
  ANSWER_NEEDS_PERSON,
  dueChoice,
  failure,
  followUpChoice,
  followUpStageProblem,
  kindChoice,
  NO_PROJECT,
  notesTooLong,
  priorityProblem,
  statusChoice,
  waitChoice,
  type BoardRouteResult
} from './todo-request-checks'

/**
 * `callerSessionId` is the calling front (its worktree id), `callerPaneKey` the pane in it.
 * `source` stamps the history line; the board page sends `ui`, everything else is `cli`.
 */
export type BoardRouteContext = {
  callerSessionId: string | null
  callerPaneKey?: string | null
  source?: TodoEventSource
}
export type BoardRouteDeps = {
  store: BoardStore
  sessions: BoardSessionDirectory
  /** Arco 4's ok requests; absent where the queue did not open. */
  approvals?: ApprovalQueue
  prWatches?: AdoPrPaneWatches
}
export type RouteParams = Record<string, unknown>

export function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export type CallerScope = {
  callerSessionId: string | null
  callerTabId: string | null
  cwd: string
  sessionCwd: string
}

/** The tab a pane key names; null for a key that is not one. */
export function tabOfPane(paneKey: unknown): string | null {
  const key = text(paneKey)
  return key ? (parsePaneKey(key)?.tabId ?? null) : null
}

/** The caller front, its pane's tab and its directory; without a cwd, the front's folder stands in. */
export function callerScope(
  params: RouteParams,
  ctx: BoardRouteContext,
  sessions: BoardSessionDirectory
): CallerScope {
  const callerSessionId = text(ctx.callerSessionId) || text(params.sessionId) || null
  let cwd = text(params.cwd)
  let sessionCwd = text(params.sessionCwd)
  if (!cwd && !sessionCwd && callerSessionId) {
    const derived = text(sessions.cwdOf(callerSessionId))
    cwd = derived
    sessionCwd = derived
  }
  return { callerSessionId, callerTabId: tabOfPane(ctx.callerPaneKey), cwd, sessionCwd }
}

export function resolveSessionOwner(
  ref: string,
  scope: CallerScope,
  sessions: BoardSessionDirectory
): { owner: TodoSessionOwner } | { error: BoardRouteResult } {
  const match = sessions.resolveOwner(ref, {
    callerSessionId: scope.callerSessionId,
    sessionCwd: scope.sessionCwd,
    callerTabId: scope.callerTabId
  })
  return 'error' in match ? { error: failure(match.error) } : match
}

/**
 * Explicit project (`none` for no project), else the one owning the caller's directory, else the
 * active one, else the first.
 */
function projectForNewTask(
  store: BoardStore,
  wanted: string,
  cwd: string
): { projectId: string | null } | { error: BoardRouteResult } {
  if (wanted.toLowerCase() === NO_PROJECT) {
    return { projectId: null }
  }
  if (wanted) {
    const found = findProject(store.projects, wanted)
    return 'error' in found ? { error: failure(found.error) } : { projectId: found.project.id }
  }
  const owner = projectOwningCwd(store.projects, cwd)
  if (owner) {
    return { projectId: owner.id }
  }
  const active = store.projects.find((project) => project.id === store.meta.activeProjectId)
  return { projectId: active?.id ?? store.projects[0]?.id ?? null }
}

export function handleTodoAdd(
  params: RouteParams,
  ctx: BoardRouteContext,
  { store, sessions }: BoardRouteDeps
): BoardRouteResult {
  const title = text(params.title)
  if (!title) {
    return failure('Tarefa sem título.')
  }
  const kindPicked = kindChoice(params.kind)
  if ('error' in kindPicked) {
    return kindPicked.error
  }
  const kind = kindPicked.kind ?? 'general'
  const statusPicked = statusChoice(params.status, kind)
  if ('error' in statusPicked) {
    return statusPicked.error
  }
  const badPriority = priorityProblem(params.priority)
  if (badPriority) {
    return failure(badPriority)
  }
  if (typeof params.notes === 'string' && params.notes) {
    const problem = notesTooLong(params.notes)
    if (problem) {
      return failure(problem)
    }
  }
  const ado = adoRefChoice(params.adoRefInput, store.meta.adoDefaults ?? {})
  if ('error' in ado) {
    return ado.error
  }
  const followUp = followUpChoice(params.followUpAt)
  if ('error' in followUp) {
    return followUp.error
  }
  const due = dueChoice(params.dueAt)
  if ('error' in due) {
    return due.error
  }
  const waitPicked = waitChoice(params, store, null)
  if ('error' in waitPicked) {
    return waitPicked.error
  }
  const person = normalizeTodoPerson(params.person)
  if (waitPicked.wait?.on === 'answer' && !person) {
    return failure(ANSWER_NEEDS_PERSON)
  }
  // Arco 3 creates an open task even when asked for `done`: it lands on the first stage.
  const status =
    statusPicked.status && statusPicked.status !== 'done'
      ? statusPicked.status
      : todoKindInitialStatus(kind)
  const misplacedDate = followUpStageProblem(followUp.followUpAt, status, waitPicked.wait)
  if (misplacedDate) {
    return misplacedDate.error
  }
  const scope = callerScope(params, ctx, sessions)
  let session: TodoSessionOwner | null = null
  if (text(params.session)) {
    const resolved = resolveSessionOwner(text(params.session), scope, sessions)
    if ('error' in resolved) {
      return resolved.error
    }
    session = resolved.owner
  }
  const project = projectForNewTask(store, text(params.project), scope.cwd)
  if ('error' in project) {
    return project.error
  }
  const notes = normalizeTodoNotes(params.notes)
  const step = normalizeTodoStep(params.step)
  const adoRef = normalizeAdoRef(ado.adoRef)
  const parentId = text(params.parentId)
  if (parentId && !store.getTodo(parentId)) {
    return failure('A tarefa mãe não está no quadro.')
  }
  const todo: TodoItem = {
    id: store.newTaskId(),
    title: normalizeTodoTitle(title),
    completed: false,
    tags: normalizeTodoTags(params.tags ?? []),
    priority: normalizeTodoPriority(params.priority),
    ...(kind !== 'general' ? { kind } : {}),
    status,
    createdAt: Date.now(),
    ...(project.projectId ? { projectId: project.projectId } : {}),
    ...(notes ? { notes } : {}),
    ...(adoRef ? { adoRef } : {}),
    ...(session ? { session } : {}),
    ...(parentId ? { parentId } : {}),
    ...(person ? { person } : {}),
    ...(followUp.followUpAt ? { followUpAt: followUp.followUpAt } : {}),
    ...(step ? { step } : {}),
    ...(waitPicked.wait ? { wait: waitPicked.wait } : {}),
    ...(due.dueAt ? { dueAt: due.dueAt } : {})
  }
  const duplicate = reviewDuplicateProblem(todo, store.todos)
  if (duplicate) {
    return failure(duplicate)
  }
  store.addTodo(todo, ctx.source ?? 'cli')
  return { ok: true, message: 'criada', data: { todo: store.getTodo(todo.id) ?? todo } }
}
