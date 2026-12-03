// One read of Orca's runtime for a route: projects, repos, workspaces, terminals and each agent's
// status, through the same RPC the `orca` CLI uses.
import { arcoRuntimeCall, type ArcoRuntimeCall } from '../runtime/arco-runtime-call'
import {
  arcoFrontName,
  arcoPaneEntry,
  arcoPaneRefFor,
  arcoTabFront
} from '../panes/arco-pane-registry'
import { buildArcoView } from './arco-session-view'
import type {
  ArcoView,
  OrcaAgentStatus,
  OrcaProject,
  OrcaRepo,
  OrcaSnapshot,
  OrcaTerminal,
  OrcaWorktree
} from './arco-session-types'
import type { ArcoCallerScope } from './arco-session-match'

type AgentStatusAnswer = { agentStatus?: { isRunningAgent: boolean; status: OrcaAgentStatus } }

async function withAgentStatus(
  call: ArcoRuntimeCall,
  terminal: OrcaTerminal
): Promise<OrcaTerminal> {
  if (!terminal.connected) {
    return terminal
  }
  try {
    const answer = await call<AgentStatusAnswer>('terminal.agentStatus', {
      terminal: terminal.handle
    })
    return {
      ...terminal,
      agentStatus: answer.agentStatus?.status ?? null,
      isRunningAgent: answer.agentStatus?.isRunningAgent
    }
  } catch {
    return terminal
  }
}

export async function readOrcaSnapshot(
  call: ArcoRuntimeCall = arcoRuntimeCall
): Promise<OrcaSnapshot> {
  const [projects, repos, worktrees, terminals] = await Promise.all([
    call<{ projects: OrcaProject[] }>('project.list'),
    call<{ repos: OrcaRepo[] }>('repo.list'),
    call<{ worktrees: OrcaWorktree[] }>('worktree.list'),
    call<{ terminals: OrcaTerminal[] }>('terminal.list', { includePreview: false })
  ])
  return {
    projects: projects.projects ?? [],
    repos: repos.repos ?? [],
    worktrees: worktrees.worktrees ?? [],
    terminals: await Promise.all(
      (terminals.terminals ?? []).map((terminal) => withAgentStatus(call, terminal))
    )
  }
}

let lastView: ArcoView | null = null

/** The view the latest route read: what synchronous readers (the board's pane lookups) see. */
export function lastArcoView(): ArcoView | null {
  return lastView
}

export async function readArcoView(
  scope: ArcoCallerScope,
  call: ArcoRuntimeCall = arcoRuntimeCall
): Promise<ArcoView> {
  const snapshot = await readOrcaSnapshot(call)
  lastView = buildArcoView(snapshot, scope, {
    factsFor: (paneKey) => {
      const ref = arcoPaneRefFor(paneKey)
      const entry = arcoPaneEntry(paneKey)
      return {
        ref,
        ...(entry?.name ? { name: entry.name } : {}),
        ...(entry?.agent ? { agent: entry.agent } : {})
      }
    },
    tabFront: arcoTabFront,
    frontName: arcoFrontName
  })
  return lastView
}
