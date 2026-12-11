// `orca todo project list|add|edit`: the board's projects.
import { isJsonRecord } from './json-record'
import { formatProjectTable } from './todo-cli-format'
import { parseTodoTarget } from './todo-cli-parse'
import { dataOf } from './todo-cli-answer'
import type { TodoCliIo } from './todo-cli-run'
import { todoUsageError } from './todo-cli-usage'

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

export async function runProject(args: readonly string[], io: TodoCliIo): Promise<void> {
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
