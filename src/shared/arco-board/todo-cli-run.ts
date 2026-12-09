// `orca todo <sub> ...`: argv -> board route -> stdout, in Arco 3 electron/cli.cjs runTodo's words.
// Pure: the CLI injects the route call (which carries the calling front), the directory and the
// terminal. A refusal throws an Error whose message the caller prints to stderr before exiting 1.
import { isJsonRecord } from './json-record'
import { kindOf, statusOf } from './task-kinds'
import {
  formatProjectTable,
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
import { isHelpFlag, todoHelpFor, todoUsageError } from './todo-cli-usage'
import { runTodoAsk } from './todo-cli-ask'
import { runTodoNotify } from './todo-cli-notify'

export type TodoCliAnswer = { ok?: boolean; message?: string; data?: unknown }

export type TodoCliIo = {
  /** One board route: resolves the app's answer; throws Error(message) when ok is false. */
  post(route: string, payload: Record<string, unknown>): Promise<TodoCliAnswer>
  cwd: string
  stdinIsTTY: boolean
  /** `project add --cwd`: the absolute directory, or throws when it is not one. */
  resolveProjectDir(raw: string): string
  /** `ask --text-file`: the file's text, the path read from the caller's directory. */
  readText(path: string): Promise<string>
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

async function runList(args: string[], io: TodoCliIo): Promise<void> {
  const { json, kind, status, project } = parseTodoList(args)
  const answer = await io.post('todo/list', project ? { project } : {})
  const listed: unknown = dataOf(answer).todos
  const todos = Array.isArray(listed) ? listed.filter(isJsonRecord) : []
  const filtered = todos
    .filter((todo) => !kind || kindOf(todo) === kind)
    .filter((todo) => !status || statusOf(todo) === status)
  io.writeOut(json ? `${JSON.stringify(filtered)}\n` : formatTodoTable(filtered))
}

/** `show` and `current` print the same: the task whole, or its JSON with the front's id. */
function printTodo(answer: TodoCliAnswer, json: boolean, io: TodoCliIo, missing: string): void {
  const data = dataOf(answer)
  const todo = todoOf(answer)
  if (!todo) {
    throw new Error(missing)
  }
  const projectName = typeof data.projectName === 'string' ? data.projectName : null
  io.writeOut(
    json
      ? `${JSON.stringify({ ...todo, sessionId: data.sessionId ?? null })}\n`
      : formatTodoDetail(todo, projectName)
  )
}

async function runShow(args: string[], io: TodoCliIo): Promise<void> {
  const target = parseTodoTarget('show', args, { flags: ['--json'] })
  const [ref] = target.words
  if (!ref) {
    throw todoUsageError('show', 'orca todo show: informe a tarefa (id ou trecho do titulo)')
  }
  const answer = await io.post('todo/show', { ref })
  printTodo(answer, target.has('--json'), io, `nenhuma tarefa encontrada para "${ref}"`)
}

async function runCurrent(args: string[], io: TodoCliIo): Promise<void> {
  const target = parseTodoTarget('current', args, { flags: ['--json'], words: 0 })
  const answer = await io.post('todo/current', {})
  printTodo(answer, target.has('--json'), io, 'nenhuma tarefa ligada a esta frente')
}

async function runLink(args: string[], io: TodoCliIo): Promise<void> {
  const target = parseTodoTarget('link', args, { flags: ['--force', '--json'] })
  const [ref] = target.words
  if (!ref) {
    throw todoUsageError('link', 'orca todo link: informe a tarefa (id ou trecho do titulo)')
  }
  const answer = await io.post('todo/link', {
    ref,
    sessionCwd: io.cwd,
    ...(target.has('--force') ? { force: true } : {})
  })
  if (target.has('--json')) {
    printTodo(answer, true, io, `nenhuma tarefa encontrada para "${ref}"`)
    return
  }
  io.writeOut(formatTodoReceipt('ligada', todoOf(answer)))
}

async function runDelete(args: string[], io: TodoCliIo): Promise<void> {
  const target = parseTodoTarget('delete', args, { flags: ['--yes', '-y'] })
  const [ref] = target.words
  if (!ref) {
    throw todoUsageError('delete', 'orca todo delete: informe a tarefa (id ou trecho do titulo)')
  }
  const found = await io.post('todo/show', { ref })
  const todo = todoOf(found)
  if (!todo) {
    throw new Error(`nenhuma tarefa encontrada para "${ref}"`)
  }
  if (!target.has('--yes') && !target.has('-y')) {
    if (!io.stdinIsTTY) {
      throw new Error('orca todo delete: sem terminal interativo, use --yes para confirmar')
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
    throw todoUsageError('add', 'orca todo: informe um titulo')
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
    ...(parsed.person ? { person: parsed.person } : {}),
    ...(parsed.followUpAt ? { followUpAt: parsed.followUpAt } : {}),
    ...(parsed.session ? { session: parsed.session, force: parsed.force, sessionCwd: io.cwd } : {})
  })
  io.writeOut(formatTodoReceipt('criada', todoOf(answer)))
}

async function runProjectAdd(args: readonly string[], io: TodoCliIo): Promise<void> {
  const words: string[] = []
  let cwd: string | null = null
  let area: string | null = null
  let json = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!
    if (arg === '--cwd' || arg === '--dir') {
      cwd = args[++index] ?? ''
    } else if (arg === '--area') {
      area = projectAreaArg('add', args[++index])
    } else if (arg === '--json') {
      json = true
    } else if (arg.startsWith('--')) {
      throw todoUsageError('project', `orca todo project add: opcao desconhecida: ${arg}`)
    } else {
      words.push(arg)
    }
  }
  if (cwd === null) {
    throw todoUsageError('project', 'orca todo project add: informe o diretorio com --cwd <dir>')
  }
  if (!cwd.trim()) {
    throw todoUsageError('project', 'orca todo project add: --cwd sem diretorio')
  }
  const dir = io.resolveProjectDir(cwd)
  const name = words.join(' ').trim()
  const answer = await io.post('project/add', {
    ...(name ? { name } : {}),
    cwd: dir,
    ...(area ? { area } : {})
  })
  const project = dataOf(answer).project
  const created = isJsonRecord(project) ? project : {}
  if (json) {
    io.writeOut(`${JSON.stringify(created)}\n`)
    return
  }
  const id = typeof created.id === 'string' ? created.id.slice(0, 8) : ''
  io.writeOut(
    `criado  ${id}  ${String(created.name ?? name)}  ${String(created.defaultCwd ?? dir)}\n`
  )
}

function projectAreaArg(verb: string, value: string | undefined): string {
  if (value !== 'work' && value !== 'personal') {
    throw todoUsageError('project', `orca todo project ${verb}: --area pede work ou personal`)
  }
  return value
}

async function runProjectEdit(args: readonly string[], io: TodoCliIo): Promise<void> {
  const words: string[] = []
  let area: string | null = null
  let json = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!
    if (arg === '--area') {
      area = projectAreaArg('edit', args[++index])
    } else if (arg === '--json') {
      json = true
    } else if (arg.startsWith('--')) {
      throw todoUsageError('project', `orca todo project edit: opcao desconhecida: ${arg}`)
    } else {
      words.push(arg)
    }
  }
  const project = words.join(' ').trim()
  if (!project) {
    throw todoUsageError('project', 'orca todo project edit: informe o projeto')
  }
  if (!area) {
    throw todoUsageError('project', 'orca todo project edit: informe a area com --area')
  }
  const answer = await io.post('project/edit', { project, area })
  const edited = dataOf(answer).project
  const row = isJsonRecord(edited) ? edited : {}
  if (json) {
    io.writeOut(`${JSON.stringify(row)}\n`)
    return
  }
  const id = typeof row.id === 'string' ? row.id.slice(0, 8) : ''
  io.writeOut(`editado  ${id}  ${String(row.name ?? project)}  ${String(row.area ?? area)}\n`)
}

async function runProject(args: readonly string[], io: TodoCliIo): Promise<void> {
  const [verb, ...rest] = args
  if (verb === 'list' || verb === 'ls') {
    const target = parseTodoTarget('project list', rest, { flags: ['--json'], words: 0 })
    const answer = await io.post('project/list', { cwd: io.cwd })
    const listed: unknown = dataOf(answer).projects
    const projects = Array.isArray(listed) ? listed.filter(isJsonRecord) : []
    io.writeOut(
      target.has('--json') ? `${JSON.stringify(projects)}\n` : formatProjectTable(projects)
    )
    return
  }
  if (verb === 'add' || verb === 'new' || verb === 'create') {
    return runProjectAdd(rest, io)
  }
  if (verb === 'edit') {
    return runProjectEdit(rest, io)
  }
  throw todoUsageError('project', `orca todo project: subcomando desconhecido: ${verb ?? ''}`)
}

/** `rest` is everything after `todo`: `['list', '--json']`, `['edit', 'abc', '--status', 'done']`. */
export async function runTodoCli(rest: readonly string[], io: TodoCliIo): Promise<void> {
  const [subcommand, ...args] = rest
  if (subcommand === undefined || subcommand === 'help' || isHelpFlag(subcommand)) {
    io.writeOut(todoHelpFor(args[0]))
    return
  }
  if (args.some(isHelpFlag)) {
    io.writeOut(todoHelpFor(subcommand))
    return
  }
  switch (subcommand) {
    case 'list':
    case 'ls':
      return runList(args, io)
    case 'show':
    case 'get':
    case 'view':
    case 'info':
      return runShow(args, io)
    case 'current':
      return runCurrent(args, io)
    case 'link':
      return runLink(args, io)
    case 'project':
    case 'projects':
      return runProject(args, io)
    case 'ask':
      return runTodoAsk(args, io)
    case 'notify':
      return runTodoNotify(args, io)
    case 'edit': {
      const payload = parseTodoEdit(args)
      if (payload.session) {
        payload.sessionCwd = io.cwd
      }
      const answer = await io.post('todo/edit', payload)
      io.writeOut(formatTodoReceipt('editada', todoOf(answer)))
      return
    }
    case 'status': {
      const [ref, status] = parseTodoTarget('status', args, { words: 2 }).words
      if (!ref || !status) {
        throw todoUsageError('status', 'orca todo status: informe a tarefa e o status')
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
