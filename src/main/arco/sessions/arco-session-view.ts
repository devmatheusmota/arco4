// Orca's projects, workspaces and terminals as Arco's projects, fronts and panes. Pure: the runtime
// reads and the pane registry come in as arguments.
import { createHash } from 'node:crypto'
import { basename } from 'node:path'
import { terminalPaneKey } from './arco-pane-key'
import {
  isArcoAgent,
  type ArcoFront,
  type ArcoGroupRow,
  type ArcoPane,
  type ArcoPaneFacts,
  type ArcoProjectRow,
  type ArcoSessionRow,
  type ArcoView,
  type OrcaSnapshot,
  type OrcaTerminal,
  type OrcaWorktree
} from './arco-session-types'

export type ArcoViewDeps = {
  factsFor: (paneKey: string) => ArcoPaneFacts
  /** The front id a tab joined; null keeps the tab its own front. */
  tabFront: (tabId: string) => string | null
  frontName: (frontId: string) => string | null
}

/** A worktree front's id: Orca's worktree ids start with the repo id, so their first characters
 *  would be the same for every front of a repo; this one is unique from its first eight. */
export function worktreeFrontId(worktreeId: string): string {
  return `w${createHash('sha256').update(worktreeId).digest('hex').slice(0, 15)}`
}

export function isWithin(path: string, root: string): boolean {
  return path === root || path.startsWith(root.endsWith('/') ? root : `${root}/`)
}

function projectRows(snapshot: OrcaSnapshot, callerCwd: string | null): ArcoProjectRow[] {
  const repoPath = new Map(snapshot.repos.map((repo) => [repo.id, repo.path]))
  const rows = snapshot.projects.map((project) => {
    const first = project.sourceRepoIds?.find((id) => repoPath.has(id))
    return {
      id: project.id,
      name: project.displayName,
      defaultCwd: first ? (repoPath.get(first) ?? null) : null,
      archived: false,
      current: false
    }
  })
  const owner = callerCwd ? projectOwningDir(rows, snapshot.worktrees, callerCwd) : null
  return rows.map((row) => ({ ...row, current: row.id === owner }))
}

/** The project whose tree (or one of its worktrees) holds `dir` most closely. */
export function projectOwningDir(
  projects: readonly ArcoProjectRow[],
  worktrees: readonly OrcaWorktree[],
  dir: string
): string | null {
  const roots = [
    ...projects.map((project) => ({ id: project.id, root: project.defaultCwd })),
    ...worktrees.map((worktree) => ({ id: worktree.projectId ?? null, root: worktree.path }))
  ]
  let best: { id: string; depth: number } | null = null
  for (const { id, root } of roots) {
    if (id && root && isWithin(dir, root) && (!best || root.length > best.depth)) {
      best = { id, depth: root.length }
    }
  }
  return best?.id ?? null
}

function agentOf(terminal: OrcaTerminal, facts: ArcoPaneFacts): string {
  if (facts.agent) {
    return facts.agent
  }
  return isArcoAgent(terminal.agentIdentity) ? terminal.agentIdentity : 'shell'
}

function statusOf(
  terminal: OrcaTerminal,
  agent: string
): Pick<ArcoSessionRow, 'status' | 'asking'> {
  if (!terminal.connected || !terminal.ptyId) {
    return { status: 'offline' }
  }
  if (terminal.agentStatus === 'permission') {
    return { status: 'asking', asking: 'permission' }
  }
  if (terminal.agentStatus === 'working') {
    return { status: 'working' }
  }
  if (terminal.agentStatus === 'idle') {
    return { status: 'waiting' }
  }
  // An agent pane whose agent exited is stopped; a shell pane at its prompt is waiting.
  return { status: agent !== 'shell' && terminal.isRunningAgent === false ? 'stopped' : 'waiting' }
}

function frontOf(
  terminal: OrcaTerminal,
  worktree: OrcaWorktree | undefined,
  project: ArcoProjectRow | undefined,
  deps: ArcoViewDeps
): ArcoFront {
  const base = {
    projectId: project?.id ?? null,
    project: project?.name ?? null,
    worktreeId: terminal.worktreeId,
    repoPath: project?.defaultCwd ?? null
  }
  if (worktree && !worktree.isMainWorktree) {
    return worktreeFront(worktree, project, deps)
  }
  const id = deps.tabFront(terminal.tabId) ?? terminal.tabId
  return {
    ...base,
    id,
    name: deps.frontName(id) ?? terminal.paneTitle ?? terminal.title ?? terminal.tabId,
    kind: 'tab',
    worktree: null,
    worktreePath: null,
    cwd: terminal.worktreePath,
    tabId: terminal.tabId
  }
}

function worktreeFront(
  worktree: OrcaWorktree,
  project: ArcoProjectRow | undefined,
  deps: ArcoViewDeps
): ArcoFront {
  return {
    id: worktreeFrontId(worktree.id),
    name: deps.frontName(worktree.id) ?? (worktree.displayName || basename(worktree.path)),
    projectId: project?.id ?? worktree.projectId ?? null,
    project: project?.name ?? null,
    kind: 'worktree',
    worktreeId: worktree.id,
    worktree: basename(worktree.path),
    worktreePath: worktree.path,
    repoPath: project?.defaultCwd ?? null,
    cwd: worktree.path,
    tabId: null
  }
}

export function buildArcoView(
  snapshot: OrcaSnapshot,
  caller: { sessionId: string | null; cwd: string | null },
  deps: ArcoViewDeps
): ArcoView {
  const worktreesById = new Map(snapshot.worktrees.map((worktree) => [worktree.id, worktree]))
  const callerTerminal = caller.sessionId
    ? snapshot.terminals.find((t) => terminalPaneKey(t) === caller.sessionId)
    : undefined
  const projects = projectRows(snapshot, callerTerminal?.worktreePath ?? caller.cwd)
  const projectsById = new Map(projects.map((project) => [project.id, project]))
  const projectOf = (worktree: OrcaWorktree | undefined): ArcoProjectRow | undefined =>
    worktree?.projectId ? projectsById.get(worktree.projectId) : undefined
  const fronts = new Map<string, ArcoFront>()
  const mounted = snapshot.terminals.flatMap((terminal) => {
    const paneKey = terminalPaneKey(terminal)
    return paneKey ? [{ terminal, paneKey }] : []
  })
  const panes: ArcoPane[] = mounted.map(({ terminal, paneKey }) => {
    const facts = deps.factsFor(paneKey)
    const worktree = worktreesById.get(terminal.worktreeId)
    const project = projectOf(worktree)
    const front =
      fronts.get(frontKey(terminal, worktree, deps)) ?? frontOf(terminal, worktree, project, deps)
    fronts.set(front.id, front)
    const agent = agentOf(terminal, facts)
    const row: ArcoSessionRow = {
      ref: facts.ref,
      id: paneKey,
      project: project?.name ?? null,
      projectId: project?.id ?? null,
      name: facts.name ?? terminal.paneTitle ?? terminal.title ?? agent,
      agent,
      cwd: terminal.worktreePath,
      ...statusOf(terminal, agent),
      parked: false,
      group: front.name,
      groupId: front.id,
      pinned: false,
      current: paneKey === caller.sessionId,
      ...(front.worktree ? { worktree: front.worktree } : {})
    }
    return { row, terminal, front }
  })
  // A worktree workspace with no pane left is still a front, as an emptied front was in Arco 3.
  for (const worktree of snapshot.worktrees) {
    if (
      !worktree.isMainWorktree &&
      !worktree.isArchived &&
      !fronts.has(worktreeFrontId(worktree.id))
    ) {
      const front = worktreeFront(worktree, projectOf(worktree), deps)
      fronts.set(front.id, front)
    }
  }
  return { projects, panes, fronts: [...fronts.values()], worktrees: snapshot.worktrees }
}

function frontKey(
  terminal: OrcaTerminal,
  worktree: OrcaWorktree | undefined,
  deps: ArcoViewDeps
): string {
  return worktree && !worktree.isMainWorktree
    ? worktreeFrontId(worktree.id)
    : (deps.tabFront(terminal.tabId) ?? terminal.tabId)
}

export function groupRows(view: ArcoView): ArcoGroupRow[] {
  return view.fronts.map((front) => {
    const inside = view.panes.filter((pane) => pane.front.id === front.id)
    return {
      id: front.id,
      name: front.name,
      project: front.project,
      projectId: front.projectId,
      panes: inside.length,
      refs: inside.map((pane) => pane.row.ref),
      ...(front.worktree ? { worktree: front.worktree, cwd: front.cwd } : {})
    }
  })
}
