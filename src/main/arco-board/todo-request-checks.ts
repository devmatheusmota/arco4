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
  sameWait,
  spelledStatuses,
  TODO_KINDS,
  todoDateRole,
  todoKindStatuses,
  todoWaitOf
} from '../../shared/arco-board/task-kinds'
import { TODO_NOTES_MAX_LENGTH, TODO_PRIORITIES } from '../../shared/arco-board/task-normalization'
import type {
  TodoAdoRef,
  TodoItem,
  TodoKind,
  TodoSessionOwner,
  TodoStatus,
  TodoWait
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
  status: TodoStatus,
  wait: TodoWait | null = null
): Refusal | null {
  if (!followUpAt || todoDateRole(status, wait)) {
    return null
  }
  if (wait) {
    return {
      error: failure(
        `A tarefa espera ${wait.on === 'item' ? 'outro item' : 'um evento'}, e isso não se cobra: ela volta sozinha quando destravar. --follow-up vale com --wait-answer (quando cobrar a resposta) ou em paused. Nada foi gravado.`
      )
    }
  }
  return {
    error: failure(
      `Em ${hyphenated(status)} a vez é sua, e a tela Hoje não lê a data. --follow-up vale numa etapa de espera ou com --wait-answer (quando cobrar a pessoa), ou em paused (o dia em que a tarefa volta para o dia): para "é meu, só a partir de ${followUpAt}", use --status paused --follow-up ${followUpAt}. Nada foi gravado.`
    )
  }
}

export const ANSWER_NEEDS_PERSON =
  '--wait-answer pede quem deve a resposta: passe --person <nome>. Nada foi gravado.'

/** `--due`: any real date; a past one is overdue, and still heads the day. */
export function dueChoice(raw: unknown): { dueAt: string | null } | Refusal {
  if (raw === undefined || raw === null || raw === '') {
    return { dueAt: null }
  }
  const dueAt = parseDateKey(raw)
  return dueAt ? { dueAt } : { error: failure(`Prazo inválido: ${String(raw)} (use AAAA-MM-DD).`) }
}

/** `#123` or `!45` as typed, an Azure DevOps link as its `#`/`!` id, else a task on the board. */
function waitItemRef(
  input: string,
  store: BoardStore,
  selfId: string | null
): { ref: string } | Refusal {
  if (/^[#!]\d{1,7}$/.test(input)) {
    return { ref: input }
  }
  const ado = parseAdoRef(input, store.meta.adoDefaults ?? {})
  if (ado && /^https?:\/\//i.test(input)) {
    const pr = ado.prs?.[0]
    return { ref: ado.workItemId > 0 ? `#${ado.workItemId}` : `!${pr?.id ?? 0}` }
  }
  const { todo, ambiguous } = findTodoByRef(store.todos, input)
  if (todo) {
    return todo.id === selfId
      ? { error: failure('A tarefa não pode esperar por ela mesma. Nada foi gravado.') }
      : { ref: todo.id }
  }
  return {
    error: failure(
      ambiguous.length > 0
        ? `--wait-item "${input}" corresponde a ${ambiguous.length} tarefas: passe o id. Nada foi gravado.`
        : `--wait-item "${input}" não é tarefa do quadro nem #id/!id do Azure DevOps. Nada foi gravado.`
    )
  }
}

/**
 * `--wait-answer`, `--wait-item <ref>` or `--wait-event <texto>`, one of them; null when none came.
 * `since` is now, unless the task already waits on the same thing: the sync rewrites it every run.
 */
export function waitChoice(
  params: Record<string, unknown>,
  store: BoardStore,
  current: TodoItem | null,
  now = Date.now()
): { wait: TodoWait | null } | Refusal {
  const item = typeof params.waitItem === 'string' ? params.waitItem.trim() : ''
  const event =
    typeof params.waitEvent === 'string' ? params.waitEvent.replace(/\s+/g, ' ').trim() : ''
  const answer = params.waitAnswer === true
  const given = [answer, Boolean(item), Boolean(event)].filter(Boolean).length
  if (given === 0) {
    return { wait: null }
  }
  if (given > 1) {
    return {
      error: failure('Use só um de --wait-answer, --wait-item e --wait-event. Nada foi gravado.')
    }
  }
  let wait: TodoWait
  if (answer) {
    wait = { on: 'answer', since: now }
  } else if (item) {
    const resolved = waitItemRef(item, store, current?.id ?? null)
    if ('error' in resolved) {
      return resolved
    }
    wait = { on: 'item', ref: resolved.ref, since: now }
  } else {
    wait = { on: 'event', what: event.slice(0, 200), since: now }
  }
  const before = current ? todoWaitOf(current) : null
  return { wait: before && sameWait(before, wait) ? before : wait }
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
