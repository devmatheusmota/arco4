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

/** `[*] <id8>  <nome>  <diretorio>[  [arquivado]]`; `*` marks the project of the current folder. */
export function formatProjectTable(projects: readonly Row[]): string {
  if (projects.length === 0) {
    return 'nenhum projeto\n'
  }
  const rows = projects.map((project) => ({
    here: project.current ? '*' : '',
    id: shortProjectId(project.id),
    name: cell(project.name),
    dir: cell(project.defaultCwd) || '-',
    archived: project.archived ? '[arquivado]' : ''
  }))
  const width = (key: 'here' | 'id' | 'name'): number =>
    Math.max(...rows.map((row) => row[key].length))
  const here = width('here')
  const id = width('id')
  const name = width('name')
  const lines = rows.map((row) =>
    `${here ? `${row.here.padEnd(here)} ` : ''}${row.id.padEnd(id)}  ${row.name.padEnd(name)}  ${
      row.dir
    }${row.archived ? `  ${row.archived}` : ''}`.trimEnd()
  )
  return `${lines.join('\n')}\n`
}

/** `orca todo --help`: Arco 3's `arco todo` USAGE, with the front verbs and the projects. */
export const TODO_CLI_USAGE = `  orca todo list [--json] [--kind <tipo>] [--status <status>] [--project <nome|id>]
      lista as tarefas; sem --json sai em tabela com id curto
      --kind <tipo>           so as tarefas desse tipo (tipos e etapas no fim)
      --status <status>       so as tarefas nesse status
      --project <nome|id>     so as tarefas desse projeto; um projeto que nao
                              existe falha (orca todo project list)

  orca todo show <ref> [--json]   mostra uma tarefa inteira: notas, tags, card do ADO

  orca todo current [--json]      a tarefa desta frente (a worktree deste terminal;
                                  na pasta do projeto, a aba)
  orca todo link <ref> [--force] [--json]
      liga a tarefa a esta frente; o PR do Azure DevOps da tarefa vai para o card
      da frente. Na pasta do projeto a frente e a aba, e o card da pasta fica sem
      a tarefa. --force tira a tarefa de outra frente aberta
  orca worktree create --name <nome> --agent claude --prompt <texto> --todo <ref>
      abre uma frente nova ja ligada a tarefa

  orca todo add <titulo> [--project <nome>] [--tag <tag>]... [--kind <tipo>]
                    [--status <status>] [--priority <nivel>] [--notes <texto>]
                    [--ado <url|id>] [--session <frente|current>]
  orca todo <titulo> [opcoes]     atalho de "add", so para titulo com mais de uma palavra
      --project <nome|id>     projeto da tarefa; sem isso, o do diretorio atual.
                              Um projeto que nao existe falha em vez de cair no
                              projeto do diretorio: confira com orca todo project list

  orca todo edit <ref> [opcoes]   edita uma tarefa existente
      --title <texto>         novo titulo
      --tag <tag>...          substitui as tags
      --add-tag <tag>...      acrescenta tags
      --remove-tag <tag>...   remove tags
      --kind <tipo>           muda o tipo; status que o tipo novo nao tem vai
                              para a primeira etapa dele
      --status <status>       uma etapa do tipo da tarefa
      --priority <nivel>      high | normal | low
      --notes <texto>         substitui as notas
      --append-notes <texto>  adiciona ao final das notas, separadas por linha em branco
      --project <nome>        move a tarefa de projeto
      --ado <url|id>          liga a um work item ou PR do Azure DevOps
      --clear-ado             remove a ligacao com o Azure DevOps
      --session <frente|current>  amarra a tarefa a uma frente (id, nome ou branch
                              da worktree, ou os 8 primeiros caracteres do id
                              da aba numa pasta de projeto, como a referencia
                              da frente no app copia); current e a deste terminal
      --clear-session         solta a tarefa da frente
      --force                 troca a frente mesmo com outra ja amarrada

  orca todo status <ref> <status>   atalho para --status
  orca todo delete <ref> [--yes]    apaga a tarefa; --yes dispensa a confirmacao

  orca todo project list [--json]
      os projetos do quadro: id curto, nome e diretorio. * marca o projeto
      que recebe o que for criado neste diretorio sem --project
  orca todo project add [<nome>] --cwd <dir> [--json]
      cadastra um projeto; sem nome, usa o nome da pasta

  tipos e etapas
      cada tipo (--kind) tem as etapas dele; paused e done valem em todos.
      todo, in-progress e review funcionam em qualquer tipo: primeira etapa,
      inicio e entrega daquele tipo
${todoKindTable()}`
