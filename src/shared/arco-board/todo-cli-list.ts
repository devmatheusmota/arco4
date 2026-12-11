// `orca todo list`: the tasks, filtered by kind, status and project, as a table or JSON.
import { isJsonRecord } from './json-record'
import {
  ALL_STATUSES_HYPHEN,
  KIND_STATUSES_HYPHEN,
  kindOf,
  statusOf,
  TODO_KINDS
} from './task-kinds'
import { formatTodoTable } from './todo-cli-format'
import { dataOf } from './todo-cli-answer'
import type { TodoCliIo } from './todo-cli-run'
import { todoUsageError } from './todo-cli-usage'

export type TodoListArgs = {
  json: boolean
  kind: string | null
  status: string | null
  project: string | null
}

/** Unknown options, stray words and impossible statuses are refused, not ignored. */
export function parseTodoList(args: readonly string[]): TodoListArgs {
  const request: TodoListArgs = { json: false, kind: null, status: null, project: null }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--json') {
      request.json = true
    } else if (arg === '--kind' || arg === '--status' || arg === '--project') {
      const value = (args[++index] ?? '').trim()
      if (!value || value.startsWith('--')) {
        throw todoUsageError('list', `orca todo list: ${arg} sem valor`)
      }
      if (arg === '--kind') {
        request.kind = value
      } else if (arg === '--status') {
        request.status = value
      } else {
        request.project = value
      }
    } else if (arg.startsWith('-')) {
      throw todoUsageError('list', `orca todo list: opcao desconhecida: ${arg}`)
    } else {
      throw todoUsageError('list', `orca todo list: argumento a mais: ${arg}`)
    }
  }
  const kind = TODO_KINDS.find((entry) => entry === request.kind)
  if (request.kind && !kind) {
    throw todoUsageError(
      'list',
      `orca todo list: tipo desconhecido: ${request.kind} (use: ${TODO_KINDS.join(' | ')})`
    )
  }
  if (request.status) {
    const status = request.status.replace(/_/g, '-')
    const known = kind ? [...KIND_STATUSES_HYPHEN[kind], 'paused', 'done'] : ALL_STATUSES_HYPHEN
    if (!known.includes(status)) {
      throw todoUsageError(
        'list',
        `orca todo list: status desconhecido: ${request.status} (use: ${known.join(' | ')})`
      )
    }
    request.status = status
  }
  return request
}

export async function runList(args: string[], io: TodoCliIo): Promise<void> {
  const { json, kind, status, project } = parseTodoList(args)
  const answer = await io.post('todo/list', project ? { project } : {})
  const listed: unknown = dataOf(answer).todos
  const todos = Array.isArray(listed) ? listed.filter(isJsonRecord) : []
  const filtered = todos
    .filter((todo) => !kind || kindOf(todo) === kind)
    .filter((todo) => !status || statusOf(todo) === status)
  io.writeOut(json ? `${JSON.stringify(filtered)}\n` : formatTodoTable(filtered))
}
