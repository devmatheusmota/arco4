// What `todo/edit` writes into a task once every field passed its check, in Arco 3's order.
import { mergeAdoRef } from '../../shared/arco-board/ado-ref'
import { sameFront } from '../../shared/arco-board/front-identity'
import { todoDateRole, todoStatusOf, todoWaitOf } from '../../shared/arco-board/task-kinds'
import {
  normalizeTodoNotes,
  normalizeTodoPerson,
  normalizeTodoPriority,
  normalizeTodoStep,
  normalizeTodoTags,
  normalizeTodoTitle
} from '../../shared/arco-board/task-normalization'
import type {
  TodoAdoRef,
  TodoItem,
  TodoSessionOwner,
  TodoWait
} from '../../shared/arco-board/task-types'
import type { RouteParams } from './todo-add-route'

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
  dueAt: string | null
  /** The wait the task ends with; undefined leaves it as it is. */
  wait: TodoWait | null | undefined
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
export function applyContent(
  todo: TodoItem,
  { params, projectId, adoRef, owner, followUpAt, dueAt, wait }: ContentChange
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
  const step = normalizeTodoStep(params.step)
  if (params.clearStep === true) {
    delete next.step
  } else if (step) {
    next.step = step
  }
  if (params.clearDue === true) {
    delete next.dueAt
  } else if (dueAt) {
    next.dueAt = dueAt
  }
  if (wait === null) {
    delete next.wait
  } else if (wait) {
    next.wait = wait
  }
  // After the status move, so a date given with a new waiting stage survives it.
  if (params.clearFollowUp === true) {
    delete next.followUpAt
  } else if (followUpAt) {
    next.followUpAt = followUpAt
  }
  // A wait that no longer chases (an item, an event) drops the chase date it carried.
  if (wait !== undefined && !todoDateRole(todoStatusOf(next), todoWaitOf(next))) {
    delete next.followUpAt
  }
  return next
}
