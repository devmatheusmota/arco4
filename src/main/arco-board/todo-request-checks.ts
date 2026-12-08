// Checks shared by the todo routes; every message is the Arco 3 cliBridge wording.
import { parseAdoRef } from '../../shared/arco-board/ado-ref'
import { localDateKey, parseDateKey } from '../../shared/arco-board/business-days'
import { sameFront } from '../../shared/arco-board/front-identity'
import { frontLabel } from '../../shared/arco-board/front-label'
import {
  hyphenated,
  parseTodoKind,
  parseTodoStatus,
  resolveTodoStatusForKind,
  spelledStatuses,
  TODO_KINDS,
  todoDateRole,
  todoKindStatuses
} from '../../shared/arco-board/task-kinds'
import { TODO_NOTES_MAX_LENGTH, TODO_PRIORITIES } from '../../shared/arco-board/task-normalization'
import type {
  TodoAdoRef,
  TodoItem,
  TodoKind,
  TodoSessionOwner,
  TodoStatus
} from '../../shared/arco-board/task-types'
import { findTodoByRef } from '../../shared/arco-board/todo-ref-match'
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
  return TODO_PRIORITIES.some((entry) => entry === priority)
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

/** `--follow-up`: a real date, today or later; absent leaves the task's as it is. */
export function followUpChoice(
  raw: unknown,
  today = localDateKey(new Date())
): { followUpAt: string | null } | Refusal {
  if (raw === undefined || raw === null || raw === '') {
    return { followUpAt: null }
  }
  const followUpAt = parseDateKey(raw)
  if (!followUpAt) {
    return { error: failure(`Data de cobrança inválida: ${String(raw)} (use AAAA-MM-DD).`) }
  }
  if (followUpAt < today) {
    return {
      error: failure(
        `A data de cobrança ${followUpAt} já passou (hoje é ${today}). Nada foi gravado.`
      )
    }
  }
  return { followUpAt }
}

/** A new date lands only where the board reads it: a wait (when to chase) or paused (when it returns). */
export function followUpStageProblem(
  followUpAt: string | null,
  status: TodoStatus
): Refusal | null {
  if (!followUpAt || todoDateRole(status)) {
    return null
  }
  return {
    error: failure(
      `Em ${hyphenated(status)} a vez é sua, e a tela Hoje não lê a data. --follow-up vale numa etapa de espera (quando cobrar a pessoa) ou em paused (o dia em que a tarefa volta para Pode atacar): para "é meu, só a partir de ${followUpAt}", use --status paused --follow-up ${followUpAt}. Nada foi gravado.`
    )
  }
}

/** `--project none` files the task without a project (PDI, health plan, what lives in no repo). */
export const NO_PROJECT = 'none'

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

export function resolveTodo(
  store: BoardStore,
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
  return { error: failure(`Nenhuma tarefa encontrada para "${ref}".`) }
}

/** Only an open front holds a task; a closed front's link is history and can be replaced. */
export function sessionConflict(
  todo: TodoItem,
  next: TodoSessionOwner,
  force: boolean,
  sessions: BoardSessionDirectory
): (BoardRouteResult & { ok: false }) | null {
  const current = todo.session && sessions.isOpen(todo.session) ? todo.session : null
  if (!current || sameFront(current, next) || force) {
    return null
  }
  return failure(
    `A tarefa já é da frente ${frontLabel(current)}. Use --force para transferir, ou --clear-session antes.`
  )
}
