// Text output of `orca todo ...` and its help block, as Arco 3 electron/cli.cjs printed them.
import { frontLabel } from './front-label'
import { isJsonRecord } from './json-record'
import { KIND_STATUSES_HYPHEN, kindOf, statusOf, TODO_KINDS } from './task-kinds'

/** A task as the app answered it: printed field by field, whatever it carries. */
export type PrintableTodo = Readonly<Record<string, unknown>>

function tagsOf(todo: PrintableTodo): string {
  const tags: unknown[] = Array.isArray(todo.tags) ? todo.tags : []
  return tags.map((tag) => `#${String(tag)}`).join(' ')
}

/** `<id8>  <status>  <titulo>[  #tags][  @<frente>]`, columns padded to the widest. */
export function formatTodoTable(todos: readonly PrintableTodo[]): string {
  if (todos.length === 0) {
    return 'nenhuma tarefa\n'
  }
  const rows = todos.map((todo) => ({
    id: String(todo.id ?? '').slice(0, 8),
    status: statusOf(todo),
    title: String(todo.title ?? ''),
    tags: tagsOf(todo),
    session: frontLabel(todo.session) ? `@${frontLabel(todo.session)}` : ''
  }))
  const idWidth = Math.max(...rows.map((row) => row.id.length))
  const statusWidth = Math.max(...rows.map((row) => row.status.length))
  return `${rows
    .map(
      (row) =>
        `${row.id.padEnd(idWidth)}  ${row.status.padEnd(statusWidth)}  ${row.title}${
          row.tags ? `  ${row.tags}` : ''
        }${row.session ? `  ${row.session}` : ''}`
    )
    .join('\n')}\n`
}

/** One line naming what a write did: `criada  <id8>  <status>  <titulo>[  #tags]`. */
export function formatTodoReceipt(verb: string, todo: PrintableTodo | null | undefined): string {
  if (!todo) {
    return `${verb}\n`
  }
  const id = String(todo.id ?? '').slice(0, 8)
  const tags = tagsOf(todo)
  return `${verb}  ${id}  ${statusOf(todo)}  ${String(todo.title ?? '')}${tags ? `  ${tags}` : ''}\n`
}

function formatSession(session: unknown): string | null {
  const label = frontLabel(session)
  if (!label || !isJsonRecord(session)) {
    return null
  }
  const parts = [label]
  if (session.agent) {
    parts.push(`(${String(session.agent)})`)
  }
  return parts.join(' ')
}

export function formatAdoRef(ref: unknown): string | null {
  if (!isJsonRecord(ref)) {
    return null
  }
  const parts = [`${String(ref.org)}/${String(ref.project)}`]
  if (ref.workItemId) {
    parts.push(`#${String(ref.workItemId)}`)
  }
  const prs: unknown[] = Array.isArray(ref.prs) ? ref.prs : []
  for (const pr of prs.filter(isJsonRecord)) {
    parts.push(` !${String(pr.id)}`)
    if (pr.repository) {
      parts.push(` (${String(pr.repository)})`)
    }
  }
  return parts.join('')
}

function formatWait(wait: unknown): string | null {
  if (!isJsonRecord(wait)) {
    return null
  }
  const since =
    typeof wait.since === 'number' && wait.since > 0
      ? ` (desde ${new Date(wait.since).toISOString().slice(0, 10)})`
      : ''
  if (wait.on === 'answer') {
    return `resposta da pessoa${since}`
  }
  if (wait.on === 'item' && typeof wait.ref === 'string') {
    return `item ${wait.ref}${since}`
  }
  if (wait.on === 'event' && typeof wait.what === 'string') {
    return `${wait.what}${since}`
  }
  return null
}

/** `orca todo show`: aligned `rotulo  valor` lines, then the notes indented by two spaces. */
export function formatTodoDetail(todo: PrintableTodo, projectName?: string | null): string {
  const lines: [string, string][] = [
    ['id', String(todo.id ?? '')],
    ['titulo', String(todo.title ?? '')],
    ['tipo', kindOf(todo)],
    ['status', statusOf(todo)],
    ['prioridade', String(todo.priority ?? 'normal')],
    ['tags', tagsOf(todo) || '-'],
    ['projeto', projectName || (todo.projectId ? String(todo.projectId) : '') || '-'],
    ['ado', formatAdoRef(todo.adoRef) || '-'],
    ['frente', formatSession(todo.session) || '-']
  ]
  // Only when set, so a task without them prints the lines skills already read.
  if (typeof todo.person === 'string' && todo.person) {
    lines.push(['pessoa', todo.person])
  }
  if (typeof todo.followUpAt === 'string' && todo.followUpAt) {
    lines.push([statusOf(todo) === 'paused' ? 'volta em' : 'cobrar em', todo.followUpAt])
  }
  if (typeof todo.step === 'string' && todo.step) {
    lines.push(['passo', todo.step])
  }
  const wait = formatWait(todo.wait)
  if (wait) {
    lines.push(['espera', wait])
  }
  if (typeof todo.dueAt === 'string' && todo.dueAt) {
    lines.push(['prazo', todo.dueAt])
  }
  if (typeof todo.plannedFor === 'string' && todo.plannedFor) {
    lines.push(['no dia', todo.plannedFor])
  }
  const createdAt = todo.createdAt
  if (createdAt && (typeof createdAt === 'number' || typeof createdAt === 'string')) {
    lines.push(['criada em', new Date(createdAt).toISOString()])
  }
  const width = Math.max(...lines.map(([label]) => label.length))
  const head = lines.map(([label, value]) => `${label.padEnd(width)}  ${value}`).join('\n')
  const notes = String(todo.notes ?? '').trim()
  return `${head}\n${notes ? `notas\n${notes.replace(/^/gm, '  ')}\n` : ''}`
}

/** Kinds and their stages, wrapped to the help's width. */
export function todoKindTable(): string {
  const indent = ' '.repeat(22)
  return TODO_KINDS.map((kind) => {
    const lines: string[] = []
    let line = ''
    for (const status of KIND_STATUSES_HYPHEN[kind]) {
      const next = line ? `${line} | ${status}` : status
      if (next.length > 58 && line) {
        lines.push(line)
        line = status
      } else {
        line = next
      }
    }
    lines.push(line)
    return lines
      .map((text, index) => (index === 0 ? `      ${kind.padEnd(16)}${text}` : `${indent}${text}`))
      .join('\n')
  }).join('\n')
}

type Row = Readonly<Record<string, unknown>>

const cell = (value: unknown): string =>
  value === undefined || value === null ? '' : String(value)

/** Orca's project ids carry a kind prefix (`repo:`); the short id is the part a person can tell apart. */
export function shortProjectId(id: unknown): string {
  return cell(id)
    .replace(/^[a-z]+:/, '')
    .slice(0, 8)
}

/** `[*] <id8>  <nome>  <diretorio>[  [trabalho]][  [arquivado]]`; `*` marks the current folder's. */
export function formatProjectTable(projects: readonly Row[]): string {
  if (projects.length === 0) {
    return 'nenhum projeto\n'
  }
  const rows = projects.map((project) => ({
    here: project.current ? '*' : '',
    id: shortProjectId(project.id),
    name: cell(project.name),
    dir: cell(project.defaultCwd) || '-',
    marks: [project.area === 'work' ? '[trabalho]' : '', project.archived ? '[arquivado]' : '']
      .filter(Boolean)
      .join('  ')
  }))
  const width = (key: 'here' | 'id' | 'name'): number =>
    Math.max(...rows.map((row) => row[key].length))
  const here = width('here')
  const id = width('id')
  const name = width('name')
  const lines = rows.map((row) =>
    `${here ? `${row.here.padEnd(here)} ` : ''}${row.id.padEnd(id)}  ${row.name.padEnd(name)}  ${
      row.dir
    }${row.marks ? `  ${row.marks}` : ''}`.trimEnd()
  )
  return `${lines.join('\n')}\n`
}
