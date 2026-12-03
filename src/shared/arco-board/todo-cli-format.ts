// Text output of `arco todo ...` and its help block, as Arco 3 electron/cli.cjs prints them.
import { KIND_STATUSES_HYPHEN, kindOf, statusOf, TODO_KINDS } from './task-kinds'

type PrintableTodo = {
  id?: unknown
  title?: unknown
  tags?: unknown
  completed?: unknown
  status?: unknown
  kind?: unknown
  priority?: unknown
  projectId?: unknown
  createdAt?: unknown
  notes?: unknown
  session?: { id?: unknown; name?: unknown; agent?: unknown } | null
  adoRef?: {
    org?: unknown
    project?: unknown
    workItemId?: unknown
    prs?: { id?: unknown; repository?: unknown }[]
  } | null
}

function tagsOf(todo: PrintableTodo): string {
  return ((todo.tags as string[] | undefined) ?? []).map((tag) => `#${tag}`).join(' ')
}

function sessionIdOf(todo: PrintableTodo | null | undefined): string {
  const id = todo?.session?.id
  return typeof id === 'string' ? id : ''
}

/** `<id8>  <status>  <titulo>[  #tags][  @<session8>]`, columns padded to the widest. */
export function formatTodoTable(todos: readonly PrintableTodo[]): string {
  if (todos.length === 0) {
    return 'nenhuma tarefa\n'
  }
  const rows = todos.map((todo) => ({
    id: String(todo.id ?? '').slice(0, 8),
    status: statusOf(todo),
    title: String(todo.title ?? ''),
    tags: tagsOf(todo),
    session: sessionIdOf(todo) ? `@${sessionIdOf(todo).slice(0, 8)}` : ''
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

function formatSession(session: PrintableTodo['session']): string | null {
  const id = sessionIdOf({ session })
  if (!id || !session) {
    return null
  }
  const parts = [id.slice(0, 8)]
  if (session.name) {
    parts.push(String(session.name))
  }
  if (session.agent) {
    parts.push(`(${String(session.agent)})`)
  }
  return parts.join(' ')
}

export function formatAdoRef(ref: PrintableTodo['adoRef']): string | null {
  if (!ref) {
    return null
  }
  const parts = [`${String(ref.org)}/${String(ref.project)}`]
  if (ref.workItemId) {
    parts.push(`#${String(ref.workItemId)}`)
  }
  for (const pr of ref.prs ?? []) {
    parts.push(` !${String(pr.id)}`)
    if (pr.repository) {
      parts.push(` (${String(pr.repository)})`)
    }
  }
  return parts.join('')
}

/** `arco todo show`: aligned `rotulo  valor` lines, then the notes indented by two spaces. */
export function formatTodoDetail(todo: PrintableTodo, projectName?: string | null): string {
  const lines: [string, string][] = [
    ['id', String(todo.id ?? '')],
    ['titulo', String(todo.title ?? '')],
    ['tipo', kindOf(todo)],
    ['status', statusOf(todo)],
    ['prioridade', String(todo.priority ?? 'normal')],
    ['tags', tagsOf(todo) || '-'],
    ['projeto', projectName || (todo.projectId as string | undefined) || '-'],
    ['ado', formatAdoRef(todo.adoRef) || '-'],
    ['sessao', formatSession(todo.session) || '-']
  ]
  if (todo.createdAt) {
    lines.push(['criada em', new Date(todo.createdAt as number).toISOString()])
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

/** The `arco todo` blocks of Arco 3's USAGE (after "Detalhe de cada um abaixo."), for helpFor. */
export const TODO_CLI_USAGE = `  arco todo list [--json] [--kind <tipo>] [--status <status>] [--project <nome|id>]
      lista as tarefas; sem --json sai em tabela com id curto
      --kind <tipo>           so as tarefas desse tipo (arco todo status --help)
      --status <status>       so as tarefas nesse status
      --project <nome|id>     so as tarefas desse projeto; um projeto que nao
                              existe falha (arco project list)

  arco todo show <ref> [--json]   mostra uma tarefa inteira: notas, tags, card do ADO

  arco todo add <titulo> [--project <nome>] [--tag <tag>]... [--kind <tipo>]
                    [--status <status>] [--priority <nivel>] [--notes <texto>]
                    [--ado <url|id>] [--session <id|current>]
  arco todo <titulo> [opcoes]     atalho de "add", so para titulo com mais de uma palavra
      --project <nome|id>     projeto da tarefa; sem isso, o do diretorio atual.
                              Um projeto que nao existe falha em vez de cair no
                              projeto do diretorio: confira com arco project list

  arco todo edit <ref> [opcoes]   edita uma tarefa existente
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
      --session <id|current>  amarra a tarefa a uma sessao do Arco
      --clear-session         solta a tarefa da sessao
      --force                 troca a sessao mesmo com outra ja amarrada

  arco todo status <ref> <status>   atalho para --status
  arco todo delete <ref> [--yes]    apaga a tarefa; --yes dispensa a confirmacao

  arco todo status - tipos e etapas
      cada tipo (--kind) tem as etapas dele; paused e done valem em todos.
      todo, in-progress e review funcionam em qualquer tipo: primeira etapa,
      inicio e entrega daquele tipo
${todoKindTable()}`
