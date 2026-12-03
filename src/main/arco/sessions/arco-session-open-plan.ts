// Where session_open puts a new pane: which project, which front, and whether it lands in a
// workspace that exists or one it creates. Pure; Arco 3's rules and refusals.
import { isExplicitPaneRef, normalizePaneRef } from '../panes/arco-pane-ref'
import { callerPane, normalizeName, type ArcoCallerScope } from './arco-session-match'
import { matchProject } from './arco-project-match'
import { isWithin } from './arco-session-view'
import {
  ARCO_AGENTS,
  type ArcoAgent,
  type ArcoFront,
  type ArcoProjectRow,
  type ArcoView
} from './arco-session-types'

/** How the new tab joins a front of the project's own tree; null leaves it a front of its own. */
export type TabFrontJoin = { id: string; name: string } | { newName: string } | null

export type OpenPlacement =
  | { kind: 'existing'; worktreeId: string; cwd: string | null; join: TabFrontJoin }
  | { kind: 'new-worktree'; repoId: string; name: string; frontName: string | null }

export type OpenPlan = {
  agent: ArcoAgent
  project: ArcoProjectRow
  /** The front named in the answer; null when the pane lands in none. */
  frontName: string | null
  placement: OpenPlacement
  name: string | null
  prompt: string | null
}

const WORKTREE_MODES = ['inherit', 'new', 'none'] as const

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

function frontByGroup(
  view: ArcoView,
  group: string,
  projectId: string | null
): { front: ArcoFront } | { newName: string } | { error: string } {
  if (isExplicitPaneRef(group)) {
    const ref = normalizePaneRef(group)
    const pane = view.panes.find((item) => item.row.ref === ref)
    return pane ? { front: pane.front } : { error: `Nenhum pane com a referência ${ref}.` }
  }
  const lowered = normalizeName(group)
  const named = view.fronts.find(
    (front) =>
      normalizeName(front.name) === lowered && (projectId === null || front.projectId === projectId)
  )
  return named ? { front: named } : { newName: group }
}

function callerFront(
  view: ArcoView,
  scope: ArcoCallerScope,
  projectId: string,
  callerCwd: string | null
): ArcoFront | null {
  const pane = callerPane(view, scope)
  if (pane) {
    return pane.front.projectId === projectId ? pane.front : null
  }
  if (!callerCwd) {
    return null
  }
  return (
    view.fronts.find(
      (front) =>
        front.kind === 'worktree' &&
        front.projectId === projectId &&
        front.worktreePath !== null &&
        isWithin(callerCwd, front.worktreePath)
    ) ?? null
  )
}

export function planSessionOpen(
  view: ArcoView,
  payload: Record<string, unknown>,
  scope: ArcoCallerScope
): { plan: OpenPlan } | { error: string } {
  const agent = text(payload.agent) || 'claude'
  if (!(ARCO_AGENTS as readonly string[]).includes(agent)) {
    return { error: `Agente desconhecido: ${agent}` }
  }
  const mode = text(payload.worktree) || 'inherit'
  if (!(WORKTREE_MODES as readonly string[]).includes(mode)) {
    return { error: `worktree deve ser inherit, new ou none (veio "${mode}")` }
  }
  const caller = callerPane(view, scope)
  const callerCwd = caller?.row.cwd ?? scope.cwd
  const explicitProject = text(payload.project)
  const group = text(payload.group)
  let explicit: ArcoProjectRow | null = null
  if (explicitProject) {
    const matched = matchProject(view, explicitProject, callerCwd)
    if ('error' in matched) {
      return matched
    }
    explicit = matched.project
  }
  const byGroup = group ? frontByGroup(view, group, explicit?.id ?? null) : null
  if (byGroup && 'error' in byGroup) {
    return byGroup
  }
  const groupFront = byGroup && 'front' in byGroup ? byGroup.front : null
  let project = explicit
  if (!project) {
    const fromFront = view.projects.find((item) => item.id === groupFront?.projectId)
    const matched = fromFront ? { project: fromFront } : matchProject(view, null, callerCwd)
    if ('error' in matched) {
      return matched
    }
    project = matched.project
  }
  const front = group ? groupFront : callerFront(view, scope, project.id, callerCwd)
  const newFrontName = byGroup && 'newName' in byGroup ? byGroup.newName : null
  const placement = placementFor(view, project, front, newFrontName, mode, callerCwd, {
    agent,
    name: text(payload.name)
  })
  if ('error' in placement) {
    return placement
  }
  return {
    plan: {
      agent: agent as ArcoAgent,
      project,
      frontName: front?.name ?? newFrontName,
      placement: placement.placement,
      name: text(payload.name) || null,
      prompt: text(payload.prompt) || null
    }
  }
}

function placementFor(
  view: ArcoView,
  project: ArcoProjectRow,
  front: ArcoFront | null,
  newFrontName: string | null,
  mode: string,
  callerCwd: string | null,
  labels: { agent: string; name: string }
): { placement: OpenPlacement } | { error: string } {
  const inside = (root: string | null): string | null =>
    callerCwd && root && isWithin(callerCwd, root) ? callerCwd : null
  if (front?.kind === 'worktree') {
    if (mode === 'new') {
      return {
        error: `A frente "${front.name}" já trabalha na worktree ${front.worktree}, e uma sessão dela não abre outra. Use --group com um nome novo para abrir uma frente com worktree própria, ou tire o --worktree para entrar nesta.`
      }
    }
    const cwd = inside(front.worktreePath)
    return { placement: { kind: 'existing', worktreeId: front.worktreeId, cwd, join: null } }
  }
  const main = view.worktrees.find(
    (worktree) => worktree.projectId === project.id && worktree.isMainWorktree
  )
  if (mode === 'new') {
    const frontName = front?.name ?? newFrontName
    const repoId = main?.repoId ?? project.id.replace(/^repo:/, '')
    const name = frontName ?? (labels.name || labels.agent)
    return { placement: { kind: 'new-worktree', repoId, name, frontName } }
  }
  const worktreeId = front?.worktreeId ?? main?.id
  if (!worktreeId) {
    return { error: `O projeto "${project.name}" não tem a árvore dele aberta no app.` }
  }
  const join: TabFrontJoin = front
    ? { id: front.id, name: front.name }
    : newFrontName
      ? { newName: newFrontName }
      : null
  const root = view.worktrees.find((worktree) => worktree.id === worktreeId)?.path ?? null
  return { placement: { kind: 'existing', worktreeId, cwd: inside(root), join } }
}
