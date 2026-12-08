// `todo/edit` route (`orca todo edit|status`, the board page): Arco 3 handleTodoEdit.
// Every field is checked before the first write, so a refusal leaves the task exactly as it was.
import { mergeAdoRef, normalizeAdoRef } from '../../shared/arco-board/ado-ref'
import { sameFront } from '../../shared/arco-board/front-identity'
import {
  normalizeTodoKind,
  statusBelongsToKind,
  todoDateRole,
  todoKindInitialStatus,
  todoStatusOf
} from '../../shared/arco-board/task-kinds'
import {
  normalizeTodoNotes,
  normalizeTodoPerson,
  normalizeTodoPriority,
  normalizeTodoTags,
  normalizeTodoTitle
} from '../../shared/arco-board/task-normalization'
import type {
  TodoAdoRef,
  TodoItem,
  TodoKind,
  TodoSessionOwner,
  TodoStatus
} from '../../shared/arco-board/task-types'
import { findProject } from './board-project-resolution'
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

function stringList(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : undefined
}

/** `tags` replaces, then `addTags` adds and `removeTags` removes (compared trimmed, lower case). */
function nextTags(current: string[], params: RouteParams): string[] | null {
  const replace = stringList(params.tags)
  const added = stringList(params.addTags) ?? []
  const removed = new Set(
    (stringList(params.removeTags) ?? []).map((tag) => tag.trim().toLowerCase())
  )
  if (!replace && added.length === 0 && removed.size === 0) {
    return null
  }
  return [...(replace ?? current), ...added].filter((tag) => !removed.has(tag.trim().toLowerCase()))
}

type ContentChange = {
  params: RouteParams
  projectId: string | null | undefined
  adoRef: TodoAdoRef | null
  owner: TodoSessionOwner | null
  followUpAt: string | null
}

function withNotes(todo: TodoItem, notes: string): TodoItem {
  const next = { ...todo }
  if (notes) {
    next.notes = notes
  } else {
    delete next.notes
  }
  return next
}

/** Title, notes, append, priority, project, ADO, session and tags, in Arco 3's order; then Arco 4's. */
function applyContent(
  todo: TodoItem,
  { params, projectId, adoRef, owner, followUpAt }: ContentChange
): TodoItem {
  let next: TodoItem = { ...todo }
  const title = normalizeTodoTitle(params.title)
  if (title) {
    next.title = title
  }
  if (typeof params.notes === 'string') {
    next = withNotes(next, normalizeTodoNotes(params.notes))
  }
  if (typeof params.appendNotes === 'string') {
    const addition = normalizeTodoNotes(params.appendNotes)
    if (addition) {
      next = withNotes(
        next,
        normalizeTodoNotes(next.notes ? `${next.notes}\n\n${addition}` : addition)
      )
    }
  }
  if (params.priority) {
    next.priority = normalizeTodoPriority(params.priority)
  }
  if (projectId !== undefined) {
    if (projectId) {
      next.projectId = projectId
    } else {
      delete next.projectId
    }
  }
  if (params.clearAdoRef === true) {
    delete next.adoRef
  } else if (adoRef) {
    next.adoRef = mergeAdoRef(next.adoRef, adoRef)
  }
  if (params.clearSession === true) {
    delete next.session
  } else if (owner && !sameFront(todo.session, owner)) {
    next.session = owner
  }
  const tags = nextTags(todo.tags, params)
  if (tags) {
    next.tags = normalizeTodoTags(tags)
  }
  const person = normalizeTodoPerson(params.person)
  if (params.clearPerson === true) {
    delete next.person
  } else if (person) {
    next.person = person
  }
  // After the status move, so a date given with a new waiting stage survives it.
  if (params.clearFollowUp === true) {
    delete next.followUpAt
  } else if (followUpAt) {
    next.followUpAt = followUpAt
  }
  return next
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
  const misplacedDate = followUpStageProblem(
    followUp.followUpAt,
    landingStatus(todo, kindPicked.kind, statusPicked.status)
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
  const role = moved ? todoDateRole(todoStatusOf(moved)) : null
  const carried =
    params.clearFollowUp !== true && role && role === todoDateRole(todoStatusOf(todo))
      ? (todo.followUpAt ?? null)
      : null
  store.updateTodo(todo.id, (current) =>
    applyContent(current, {
      params,
      projectId,
      adoRef,
      owner,
      followUpAt: followUp.followUpAt ?? carried
    })
  )
  return { ok: true, message: 'editada', data: { todo: store.getTodo(todo.id) } }
}
