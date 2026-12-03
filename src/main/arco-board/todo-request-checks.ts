// Checks shared by the todo routes; every message is the Arco 3 cliBridge wording.
import { parseAdoRef } from '../../shared/arco-board/ado-ref'
import {
  parseTodoKind,
  parseTodoStatus,
  resolveTodoStatusForKind,
  spelledStatuses,
  TODO_KINDS,
  todoKindStatuses
} from '../../shared/arco-board/task-kinds'
import { TODO_NOTES_MAX_LENGTH, TODO_PRIORITIES } from '../../shared/arco-board/task-normalization'
import type {
  TodoAdoRef,
  TodoItem,
  TodoKind,
  TodoPriority,
  TodoSessionOwner,
  TodoStatus
} from '../../shared/arco-board/task-types'
import { findTodoByRef, normalizePaneRef } from '../../shared/arco-board/todo-ref-match'
import type { BoardSessionDirectory } from './board-session-directory'
import type { BoardStore } from './board-store'

export type BoardRouteResult =
  | { ok: true; message?: string; data?: unknown }
  | { ok: false; message: string }

export type Refusal = { error: BoardRouteResult & { ok: false } }

export function failure(message: string): BoardRouteResult & { ok: false } {
  return { ok: false, message }
}

export function kindChoice(raw: unknown): { kind: TodoKind | null } | Refusal {
  if (raw === undefined || raw === null || raw === '') {
    return { kind: null }
  }
  const kind = parseTodoKind(raw)
  if (kind) {
    return { kind }
  }
  return { error: failure(`Tipo desconhecido: ${String(raw)} (use: ${TODO_KINDS.join(' | ')})`) }
}

/** Read against the kind the task has, or is about to have. */
export function statusChoice(
  raw: unknown,
  kind: TodoKind
): { status: TodoStatus | null } | Refusal {
  if (!raw) {
    return { status: null }
  }
  const known = spelledStatuses(todoKindStatuses(kind))
  const parsed = parseTodoStatus(raw)
  if (!parsed) {
    return { error: failure(`Status desconhecido: ${String(raw)} (use: ${known})`) }
  }
  const status = resolveTodoStatusForKind(parsed, kind)
  if (status) {
    return { status }
  }
  return {
    error: failure(`Status ${String(raw)} não existe para tarefas do tipo ${kind} (use: ${known})`)
  }
}

export function priorityProblem(priority: unknown): string | null {
  if (priority === undefined || priority === null || priority === '') {
    return null
  }
  return TODO_PRIORITIES.includes(priority as TodoPriority)
    ? null
    : `Prioridade desconhecida: ${String(priority)} (use: ${TODO_PRIORITIES.join(' | ')})`
}

/** Refuses a note that would not fit whole instead of clamping its tail away. */
export function notesTooLong(text: string, existing = ''): string | null {
  const combined = existing ? `${existing}\n\n${text}` : text
  if (combined.length <= TODO_NOTES_MAX_LENGTH) {
    return null
  }
  return `Notas grandes demais: ${combined.length} caracteres, o limite e ${TODO_NOTES_MAX_LENGTH}. Nada foi gravado.`
}

export type AdoDefaults = { org?: string; project?: string }

export function adoRefChoice(
  input: unknown,
  defaults: AdoDefaults
): { adoRef: TodoAdoRef | null } | Refusal {
  if (typeof input !== 'string' || !input) {
    return { adoRef: null }
  }
  const adoRef = parseAdoRef(input, defaults)
  if (adoRef) {
    return { adoRef }
  }
  if (/^[!#]?\d{1,7}$/.test(input.trim()) && (!defaults.org || !defaults.project)) {
    return {
      error: failure(
        `Não dá para resolver "${input}" sem a organização e o projeto do Azure DevOps: preencha-os em Preferências ou passe a URL completa do work item.`
      )
    }
  }
  return {
    error: failure(
      `Referência ADO não reconhecida: ${input}. Aceito: id do work item, URL de work item (_workitems/edit/<id>) ou URL de pull request.`
    )
  }
}

/** Task first: bare digits are a PR number or a title piece far more often than a pane. */
export function resolveTodo(
  store: BoardStore,
  sessions: BoardSessionDirectory,
  rawRef: unknown,
  verb: string
): { todo: TodoItem } | Refusal {
  const ref = typeof rawRef === 'string' ? rawRef.trim() : ''
  if (!ref) {
    return { error: failure(`Informe qual tarefa ${verb}.`) }
  }
  const { todo, ambiguous } = findTodoByRef(store.todos, ref)
  if (todo) {
    return { todo }
  }
  if (ambiguous.length > 0) {
    const names = ambiguous
      .slice(0, 3)
      .map((item) => `${item.id.slice(0, 8)} ${item.title}`)
      .join('; ')
    return { error: failure(`"${ref}" corresponde a ${ambiguous.length} tarefas: ${names}…`) }
  }
  const asPane = normalizePaneRef(ref)
  if (asPane && sessions.hasPaneRef(asPane)) {
    return {
      error: failure(
        `${asPane} é um pane, não uma tarefa. Para mandar texto: arco session send ${asPane} <texto>. Para ver os panes: arco session list.`
      )
    }
  }
  if (asPane && ref.toLowerCase().startsWith('pa-')) {
    return {
      error: failure(
        `${asPane} tem cara de referência de pane, não de tarefa, e nenhum pane atende por ela. Veja os panes abertos com arco session list.`
      )
    }
  }
  return { error: failure(`Nenhuma tarefa encontrada para "${ref}".`) }
}

/** Only an open pane holds a task; a closed pane's link is history and can be replaced. */
export function sessionConflict(
  todo: TodoItem,
  next: TodoSessionOwner,
  force: boolean,
  sessions: BoardSessionDirectory
): (BoardRouteResult & { ok: false }) | null {
  const current = todo.session && sessions.isOpen(todo.session.id) ? todo.session : null
  if (!current || current.id === next.id || force) {
    return null
  }
  const label = current.name
    ? `${current.id.slice(0, 8)} (${current.name})`
    : current.id.slice(0, 8)
  return failure(
    `A tarefa já é da sessão ${label}. Use --force para transferir, ou --clear-session antes.`
  )
}
