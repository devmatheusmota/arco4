// `todo/edit` route (`orca todo edit|status`, the board page): Arco 3 handleTodoEdit.
// Every field is checked before the first write, so a refusal leaves the task exactly as it was.
import { normalizeAdoRef } from '../../shared/arco-board/ado-ref'
import {
  normalizeTodoKind,
  statusBelongsToKind,
  todoDateRole,
  todoKindInitialStatus,
  todoStatusOf,
  todoWaitOf
} from '../../shared/arco-board/task-kinds'
import { normalizeTodoPerson } from '../../shared/arco-board/task-normalization'
import type {
  TodoItem,
  TodoKind,
  TodoSessionOwner,
  TodoStatus
} from '../../shared/arco-board/task-types'
import { findProject } from './board-project-resolution'
import { applyContent } from './todo-edit-content'
import {
  callerScope,
  resolveSessionOwner,
  text,
  type BoardRouteContext,
  type BoardRouteDeps,
  type RouteParams
} from './todo-add-route'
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
  resolveTodo,
  sessionConflict,
  statusChoice,
  waitChoice,
  type BoardRouteResult
} from './todo-request-checks'

/** Where the edit leaves the task, read before any write: the store's setKind, then setStatus. */
function landingStatus(
  todo: TodoItem,
  kind: TodoKind | null,
  status: TodoStatus | null
): TodoStatus {
  if (status) {
    return status
  }
  const from = todoStatusOf(todo)
  if (!kind || kind === normalizeTodoKind(todo.kind) || statusBelongsToKind(from, kind)) {
    return from
  }
  return todoKindInitialStatus(kind)
}

export function handleTodoEdit(
  params: RouteParams,
  ctx: BoardRouteContext,
  { store, sessions }: BoardRouteDeps
): BoardRouteResult {
  const found = resolveTodo(store, params.ref, 'editar')
  if ('error' in found) {
    return found.error
  }
  const { todo } = found
  let projectId: string | null | undefined
  if (typeof params.project === 'string') {
    const wanted = params.project.trim()
    if (wanted.toLowerCase() === NO_PROJECT) {
      projectId = null
    } else if (wanted) {
      const target = findProject(store.projects, wanted)
      if ('error' in target) {
        return failure(target.error)
      }
      projectId = target.project.id
    } else {
      projectId = null
    }
  }
  const kindPicked = kindChoice(params.kind)
  if ('error' in kindPicked) {
    return kindPicked.error
  }
  const statusPicked = statusChoice(params.status, kindPicked.kind ?? normalizeTodoKind(todo.kind))
  if ('error' in statusPicked) {
    return statusPicked.error
  }
  const badPriority = priorityProblem(params.priority)
  if (badPriority) {
    return failure(badPriority)
  }
  if (typeof params.notes === 'string') {
    const problem = notesTooLong(params.notes)
    if (problem) {
      return failure(problem)
    }
  }
  if (typeof params.appendNotes === 'string') {
    const base = typeof params.notes === 'string' ? params.notes : (todo.notes ?? '')
    const problem = notesTooLong(params.appendNotes, base)
    if (problem) {
      return failure(problem)
    }
  }
  const followUp =
    params.clearFollowUp === true ? { followUpAt: null } : followUpChoice(params.followUpAt)
  if ('error' in followUp) {
    return followUp.error
  }
  const due = params.clearDue === true ? { dueAt: null } : dueChoice(params.dueAt)
  if ('error' in due) {
    return due.error
  }
  const waitPicked = waitChoice(params, store, todo)
  if ('error' in waitPicked) {
    return waitPicked.error
  }
  if (params.clearWait === true && waitPicked.wait) {
    return failure('--clear-wait e --wait-* juntos se anulam. Nada foi gravado.')
  }
  const wait = params.clearWait === true ? null : (waitPicked.wait ?? undefined)
  const landingWait = wait === undefined ? todoWaitOf(todo) : wait
  const landingPerson =
    params.clearPerson === true ? '' : normalizeTodoPerson(params.person) || (todo.person ?? '')
  if (landingWait?.on === 'answer' && !landingPerson) {
    return failure(ANSWER_NEEDS_PERSON)
  }
  const misplacedDate = followUpStageProblem(
    followUp.followUpAt,
    landingStatus(todo, kindPicked.kind, statusPicked.status),
    landingWait
  )
  if (misplacedDate) {
    return misplacedDate.error
  }
  const clearAdo = params.clearAdoRef === true
  const ado = clearAdo
    ? { adoRef: null }
    : adoRefChoice(params.adoRefInput, store.meta.adoDefaults ?? {})
  if ('error' in ado) {
    return ado.error
  }
  let owner: TodoSessionOwner | null = null
  if (params.clearSession !== true && text(params.session)) {
    const resolved = resolveSessionOwner(
      text(params.session),
      callerScope(params, ctx, sessions),
      sessions
    )
    if ('error' in resolved) {
      return resolved.error
    }
    const conflict = sessionConflict(todo, resolved.owner, params.force === true, sessions)
    if (conflict) {
      return conflict
    }
    owner = resolved.owner
  }

  const source = ctx.source ?? 'cli'
  if (kindPicked.kind) {
    store.setKind(todo.id, kindPicked.kind, source)
  }
  if (statusPicked.status) {
    store.setStatus(todo.id, statusPicked.status, source)
  }
  const adoRef = normalizeAdoRef(ado.adoRef)
  // A kind change passes through the new kind's first stage; a wait it ends in keeps its date.
  const moved = store.getTodo(todo.id)
  const role = moved ? todoDateRole(todoStatusOf(moved), landingWait) : null
  const carried =
    params.clearFollowUp !== true &&
    role &&
    role === todoDateRole(todoStatusOf(todo), todoWaitOf(todo))
      ? (todo.followUpAt ?? null)
      : null
  store.updateTodo(todo.id, (current) =>
    applyContent(current, {
      params,
      projectId,
      adoRef,
      owner,
      followUpAt: followUp.followUpAt ?? carried,
      dueAt: due.dueAt,
      wait
    })
  )
  return { ok: true, message: 'editada', data: { todo: store.getTodo(todo.id) } }
}
