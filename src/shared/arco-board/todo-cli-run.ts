// `arco todo <sub> ...`: argv -> route call -> stdout, as Arco 3 electron/cli.cjs runTodo.
// Pure: the CLI shell (P1) injects the HTTP post, the env and the terminal. A refusal throws an
// Error whose message the caller prints to stderr before exiting 1; success returns (exit 0).
import { isJsonRecord } from './json-record'
import { kindOf, statusOf } from './task-kinds'
import {
  formatTodoDetail,
  formatTodoReceipt,
  formatTodoTable,
  type PrintableTodo
} from './todo-cli-format'
import {
  parseTodo,
  parseTodoEdit,
  parseTodoImplicit,
  parseTodoList,
  parseTodoTarget
} from './todo-cli-parse'

export type TodoCliAnswer = { ok?: boolean; message?: string; data?: unknown; stale?: boolean }

export type TodoCliIo = {
  /** POST /cli/<route>: resolves the app's answer; throws Error(message) when ok is false. */
  post(route: string, payload: Record<string, unknown>): Promise<TodoCliAnswer>
  env: { ARCO_SESSION_ID?: string }
  cwd: string
  stdinIsTTY: boolean
  /** Prints the question and resolves what the person typed (delete confirmation). */
  ask(question: string): Promise<string>
  writeOut(text: string): void
  writeErr(text: string): void
}

function dataOf(answer: TodoCliAnswer): Record<string, unknown> {
  return isJsonRecord(answer.data) ? answer.data : {}
}

function todoOf(answer: TodoCliAnswer): PrintableTodo | null {
  const todo = dataOf(answer).todo
  return isJsonRecord(todo) ? todo : null
}

/** Sent with --session so the app can answer `current`: the pane id, then the directory. */
function sessionScope(io: TodoCliIo): Record<string, string> {
  const sessionId = (io.env.ARCO_SESSION_ID ?? '').trim()
  return { ...(sessionId ? { sessionId } : {}), sessionCwd: io.cwd }
}

async function runList(args: string[], io: TodoCliIo): Promise<void> {
  const { json, kind, status, project } = parseTodoList(args)
  const answer = await io.post('todo/list', project ? { project } : {})
  if (project) {
    if (answer.stale) {
      throw new Error('arco todo list: o app nao respondeu; --project precisa dele')
    }
    if (!dataOf(answer).project) {
      throw new Error(
        'arco todo list: o app aberto e de uma versao que nao filtra por projeto; atualize ou reinicie o app para usar --project'
      )
    }
  }
  const listed: unknown = dataOf(answer).todos
  const todos = Array.isArray(listed) ? listed.filter(isJsonRecord) : []
  if (answer.stale) {
    io.writeErr('aviso: o app nao respondeu; lista lida do arquivo em disco\n')
  }
  const filtered = todos
    .filter((todo) => !kind || kindOf(todo) === kind)
    .filter((todo) => !status || statusOf(todo) === status)
  io.writeOut(json ? `${JSON.stringify(filtered)}\n` : formatTodoTable(filtered))
}

async function runShow(args: string[], io: TodoCliIo): Promise<void> {
  const target = parseTodoTarget('show', args, { flags: ['--json'] })
  const [ref] = target.words
  if (!ref) {
    throw new Error('arco todo show: informe a tarefa (id ou trecho do titulo)')
  }
  const answer = await io.post('todo/show', { ref })
  const data = dataOf(answer)
  const todo = todoOf(answer)
  if (!todo) {
    throw new Error(`nenhuma tarefa encontrada para "${ref}"`)
  }
  const projectName = typeof data.projectName === 'string' ? data.projectName : null
  io.writeOut(
    target.has('--json')
      ? `${JSON.stringify({ ...todo, sessionId: data.sessionId ?? null })}\n`
      : formatTodoDetail(todo, projectName)
  )
}

async function runDelete(args: string[], io: TodoCliIo): Promise<void> {
  const target = parseTodoTarget('delete', args, { flags: ['--yes', '-y'] })
  const [ref] = target.words
  if (!ref) {
    throw new Error('arco todo delete: informe a tarefa (id ou trecho do titulo)')
  }
  const found = await io.post('todo/show', { ref })
  const todo = todoOf(found)
  if (!todo) {
    throw new Error(`nenhuma tarefa encontrada para "${ref}"`)
  }
  if (!target.has('--yes') && !target.has('-y')) {
    if (!io.stdinIsTTY) {
      throw new Error('arco todo delete: sem terminal interativo, use --yes para confirmar')
    }
    const reply = await io.ask(`apagar ${formatTodoReceipt('', todo).trim()}? [s/N] `)
    if (!/^(s|sim|y|yes)$/i.test(reply.trim())) {
      io.writeOut('cancelado\n')
      return
    }
  }
  const answer = await io.post('todo/delete', { ref: todo.id })
  io.writeOut(formatTodoReceipt('apagada', todoOf(answer) ?? todo))
}

async function runAdd(rest: string[], explicit: boolean, io: TodoCliIo): Promise<void> {
  const parsed = explicit ? parseTodo(rest.slice(1)) : parseTodoImplicit(rest)
  if (!parsed.title) {
    throw new Error('arco todo: informe um titulo')
  }
  const answer = await io.post('todo', {
    title: parsed.title,
    tags: parsed.tags,
    cwd: io.cwd,
    ...(parsed.project ? { project: parsed.project } : {}),
    ...(parsed.kind ? { kind: parsed.kind } : {}),
    ...(parsed.status ? { status: parsed.status } : {}),
    ...(parsed.priority ? { priority: parsed.priority } : {}),
    ...(parsed.notes !== null ? { notes: parsed.notes } : {}),
    ...(parsed.adoRefInput ? { adoRefInput: parsed.adoRefInput } : {}),
    ...(parsed.session ? { session: parsed.session, force: parsed.force, ...sessionScope(io) } : {})
  })
  io.writeOut(formatTodoReceipt('criada', todoOf(answer)))
}

/** `rest` is everything after `todo`: `['list', '--json']`, `['edit', 'abc', '--status', 'done']`. */
export async function runTodoCli(rest: readonly string[], io: TodoCliIo): Promise<void> {
  const [subcommand, ...args] = rest
  switch (subcommand) {
    case 'list':
    case 'ls':
      return runList(args, io)
    case 'show':
    case 'get':
    case 'view':
    case 'info':
      return runShow(args, io)
    case 'edit': {
      const payload = parseTodoEdit(args)
      if (payload.session) {
        Object.assign(payload, sessionScope(io))
      }
      const answer = await io.post('todo/edit', payload)
      io.writeOut(formatTodoReceipt('editada', todoOf(answer)))
      return
    }
    case 'status': {
      const [ref, status] = parseTodoTarget('status', args, { words: 2 }).words
      if (!ref || !status) {
        throw new Error('arco todo status: informe a tarefa e o status')
      }
      const answer = await io.post('todo/edit', { ref, status })
      io.writeOut(formatTodoReceipt(status, todoOf(answer)))
      return
    }
    case 'delete':
    case 'del':
    case 'rm':
    case 'remove':
      return runDelete(args, io)
    default:
      return runAdd(
        [...rest],
        subcommand === 'add' || subcommand === 'new' || subcommand === 'create',
        io
      )
  }
}
