// What arco reads from Orca's runtime, and the rows it prints (the Arco 3 output contract).

export type OrcaProject = { id: string; displayName: string; sourceRepoIds?: string[] }
export type OrcaRepo = { id: string; path: string; displayName: string }
export type OrcaWorktree = {
  id: string
  repoId: string
  projectId?: string
  path: string
  displayName?: string
  isMainWorktree: boolean
  isArchived?: boolean
}
export type OrcaAgentStatus = 'working' | 'permission' | 'idle' | null
export type OrcaTerminal = {
  handle: string
  ptyId: string | null
  worktreeId: string
  worktreePath: string
  tabId: string
  leafId: string
  title: string | null
  paneTitle?: string
  connected: boolean
  writable: boolean
  agentIdentity?: string
  agentStatus?: OrcaAgentStatus
  isRunningAgent?: boolean
}

export type OrcaSnapshot = {
  projects: OrcaProject[]
  repos: OrcaRepo[]
  worktrees: OrcaWorktree[]
  terminals: OrcaTerminal[]
}

export type ArcoAgent = 'claude' | 'codex' | 'opencode' | 'shell'
export const ARCO_AGENTS: readonly ArcoAgent[] = ['claude', 'codex', 'opencode', 'shell']

export function isArcoAgent(value: unknown): value is ArcoAgent {
  return ARCO_AGENTS.some((agent) => agent === value)
}

/** Arco's own facts about a pane, from the pane registry. */
export type ArcoPaneFacts = { ref: string; name?: string; agent?: string }

export type ArcoProjectRow = {
  id: string
  name: string
  defaultCwd: string | null
  archived: boolean
  current: boolean
}

/** A front: a worktree workspace of its own (every pane in it), or one tab in a project's tree. */
export type ArcoFront = {
  id: string
  name: string
  projectId: string | null
  project: string | null
  kind: 'worktree' | 'tab'
  worktreeId: string
  /** The worktree's folder name, when the front has a worktree of its own. */
  worktree: string | null
  worktreePath: string | null
  repoPath: string | null
  cwd: string
  tabId: string | null
}

export type ArcoSessionRow = {
  ref: string
  id: string
  project: string | null
  projectId: string | null
  name: string
  agent: string
  cwd: string
  status: 'working' | 'waiting' | 'stopped' | 'disabled' | 'offline' | 'asking'
  asking?: string
  parked: boolean
  group?: string
  groupId?: string
  pinned: boolean
  current: boolean
  worktree?: string
}

/** A pane with what arco needs to act on it, beside the row it prints. */
export type ArcoPane = { row: ArcoSessionRow; terminal: OrcaTerminal; front: ArcoFront }

export type ArcoGroupRow = {
  id: string
  name: string
  project: string | null
  projectId: string | null
  panes: number
  refs: string[]
  worktree?: string
  cwd?: string
}

export type ArcoView = {
  projects: ArcoProjectRow[]
  panes: ArcoPane[]
  fronts: ArcoFront[]
  worktrees: OrcaWorktree[]
}
