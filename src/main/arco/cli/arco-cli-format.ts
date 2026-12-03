// The `arco` CLI's text tables, in Arco 3's columns: scripts and people read them by position.

type Row = Record<string, unknown>

const text = (value: unknown): string =>
  value === undefined || value === null ? '' : String(value)

function widthOf<T extends Record<string, string>>(rows: readonly T[], key: keyof T): number {
  return Math.max(...rows.map((row) => row[key]!.length))
}

export function formatSessionTable(sessions: readonly Row[]): string {
  if (sessions.length === 0) {
    return 'nenhuma sessao\n'
  }
  const rows = sessions.map((session) => ({
    here: session.current ? '*' : '',
    ref: text(session.ref),
    group: text(session.group),
    agent: text(session.agent),
    status: text(session.status),
    project: text(session.project),
    name: text(session.name),
    marks: [
      session.pinned ? '[orq]' : '',
      session.parked ? '[parked]' : '',
      session.todo ? `#${text(session.todo).slice(0, 8)}` : '',
      session.worktree ? `[${text(session.worktree)}]` : ''
    ]
      .filter(Boolean)
      .join(' ')
  }))
  const here = widthOf(rows, 'here')
  const ref = widthOf(rows, 'ref')
  const group = widthOf(rows, 'group')
  const agent = widthOf(rows, 'agent')
  const status = widthOf(rows, 'status')
  const project = widthOf(rows, 'project')
  const lines = rows.map(
    (row) =>
      `${here ? `${row.here.padEnd(here)} ` : ''}${row.ref.padEnd(ref)}  ${
        group ? `${row.group.padEnd(group)}  ` : ''
      }${row.agent.padEnd(agent)}  ${row.status.padEnd(status)}  ${row.project.padEnd(project)}  ${
        row.name
      }${row.marks ? `  ${row.marks}` : ''}`
  )
  return `${lines.join('\n')}\n`
}

export function formatGroupTable(groups: readonly Row[]): string {
  if (groups.length === 0) {
    return 'nenhuma frente de trabalho\n'
  }
  const rows = groups.map((group) => ({
    id: text(group.id).slice(0, 8),
    name: text(group.name),
    project: text(group.project),
    panes: `${text(group.panes ?? 0)} pane(s)`,
    refs: (Array.isArray(group.refs) ? group.refs : []).map(text).join(' '),
    worktree: group.worktree ? `[${text(group.worktree)}]` : ''
  }))
  const id = widthOf(rows, 'id')
  const name = widthOf(rows, 'name')
  const project = widthOf(rows, 'project')
  const panes = widthOf(rows, 'panes')
  const lines = rows.map((row) =>
    `${id ? `${row.id.padEnd(id)}  ` : ''}${row.name.padEnd(name)}  ${row.project.padEnd(
      project
    )}  ${row.panes.padEnd(panes)}  ${row.refs}${row.worktree ? `  ${row.worktree}` : ''}`.trimEnd()
  )
  return `${lines.join('\n')}\n`
}

export function formatProjectTable(projects: readonly Row[]): string {
  if (projects.length === 0) {
    return 'nenhum projeto\n'
  }
  const rows = projects.map((project) => ({
    here: project.current ? '*' : '',
    id: shortProjectId(project.id),
    name: text(project.name),
    dir: text(project.defaultCwd) || '-',
    archived: project.archived ? '[arquivado]' : ''
  }))
  const here = widthOf(rows, 'here')
  const id = widthOf(rows, 'id')
  const name = widthOf(rows, 'name')
  const lines = rows.map((row) =>
    `${here ? `${row.here.padEnd(here)} ` : ''}${row.id.padEnd(id)}  ${row.name.padEnd(name)}  ${
      row.dir
    }${row.archived ? `  ${row.archived}` : ''}`.trimEnd()
  )
  return `${lines.join('\n')}\n`
}

/** Orca's project ids carry a kind prefix (`repo:`); the short id is the part a person can tell apart. */
export function shortProjectId(id: unknown): string {
  return text(id)
    .replace(/^[a-z]+:/, '')
    .slice(0, 8)
}
