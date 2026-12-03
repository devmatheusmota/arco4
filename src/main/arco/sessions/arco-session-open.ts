// session_open: launches the agent with Orca's agent.launch (a shell with terminal.create) where
// the plan says, in the background, with the first prompt in the launch itself so it survives the
// agent's trust screen. Then records the pane's name, agent and front.
import { randomUUID } from 'node:crypto'
import {
  isWorkspaceKey,
  worktreeWorkspaceKey
} from '../../../shared/workspace/identity/workspace-scope'
import {
  arcoPaneRefFor,
  setArcoFrontName,
  setArcoPaneFacts,
  setArcoTabFront
} from '../panes/arco-pane-registry'
import { arcoRuntimeCall, type ArcoRuntimeCall } from '../runtime/arco-runtime-call'
import { refuse, type ArcoAnswer, type ArcoCaller, type ArcoRoute } from '../server/arco-routes'
import { readArcoView } from './arco-orca-snapshot'
import { planSessionOpen, type OpenPlan } from './arco-session-open-plan'

/** A task tie for `todo`, plugged in by the board module; resolved before anything opens. */
export type ArcoSessionTodoLinker = (args: {
  todo: string
  force: boolean
  caller: ArcoCaller
}) => Promise<
  | { error: string }
  | {
      title: string
      commit: (session: {
        paneKey: string
        agent: string
        projectId: string
        name: string | null
      }) => Promise<{ data: Record<string, unknown>; message: string }>
    }
>

/**
 * `project` named in another catalog (the board's Arco 3 projects): the Orca repo it maps to,
 * a refusal, or null to match it against Orca's own projects.
 */
export type ArcoSessionProjectResolver = (
  ref: string
) => Promise<{ repoId: string } | { error: string } | null>

let todoLinker: ArcoSessionTodoLinker | null = null
let projectResolver: ArcoSessionProjectResolver | null = null

export function setArcoSessionTodoLinker(linker: ArcoSessionTodoLinker | null): void {
  todoLinker = linker
}

export function setArcoSessionProjectResolver(resolver: ArcoSessionProjectResolver | null): void {
  projectResolver = resolver
}

async function projectRepo(
  payload: Record<string, unknown>
): Promise<{ repoId: string | null } | { error: string }> {
  const ref = typeof payload.project === 'string' ? payload.project.trim() : ''
  const resolved = ref && projectResolver ? await projectResolver(ref) : null
  return resolved ?? { repoId: null }
}

type Launched = { handle: string; paneKey: string; worktreeId: string | null }

/**
 * The workspace of the pane that asked, so a new worktree opens as its child, the way Orca's own
 * CLI does from ORCA_WORKSPACE_ID. Sent as the inferred parent: when Orca cannot resolve it the
 * worktree is still created, only without the tie.
 */
export function callerParentWorkspace(
  panes: readonly { row: { id: string }; terminal: { worktreeId: string } }[],
  sessionId: string | null
): string | null {
  const worktreeId = sessionId
    ? panes.find((pane) => pane.row.id === sessionId)?.terminal.worktreeId
    : undefined
  if (!worktreeId) {
    return null
  }
  return isWorkspaceKey(worktreeId) ? worktreeId : worktreeWorkspaceKey(worktreeId)
}

async function createWorktree(
  plan: OpenPlan,
  call: ArcoRuntimeCall,
  name: string,
  parent: string | null
) {
  const placement = plan.placement
  if (placement.kind !== 'new-worktree') {
    return placement.worktreeId
  }
  const created = await call<{ worktree?: { id?: string }; id?: string }>(
    'worktree.create',
    {
      repo: `id:${placement.repoId}`,
      name,
      activate: false,
      ...(parent ? { envParentWorkspace: parent } : {})
    },
    120_000
  )
  const id = created.worktree?.id ?? created.id
  if (!id) {
    refuse('O app criou a worktree mas não disse qual; abra a sessão nela pelo app.')
  }
  return id!
}

async function launch(
  plan: OpenPlan,
  call: ArcoRuntimeCall,
  name: string | null,
  parent: string | null
): Promise<Launched> {
  const placement = plan.placement
  if (plan.agent === 'shell') {
    const worktreeId = await createWorktree(
      plan,
      call,
      placement.kind === 'new-worktree' ? placement.name : '',
      parent
    )
    const created = await call<{ terminal: { handle: string; paneKey: string } }>(
      'terminal.create',
      { worktree: `id:${worktreeId}`, ...(name ? { title: name } : {}) }
    )
    return { handle: created.terminal.handle, paneKey: created.terminal.paneKey, worktreeId }
  }
  const reserved = `${randomUUID()}:${randomUUID()}`
  const target =
    placement.kind === 'existing'
      ? { kind: 'existing', worktree: `id:${placement.worktreeId}` }
      : {
          kind: 'create-worktree',
          create: {
            repo: `id:${placement.repoId}`,
            name: placement.name,
            activate: false,
            ...(parent ? { envParentWorkspace: parent } : {})
          }
        }
  const launched = await call<{
    outcome: { kind: string; handle?: string; paneKey?: string }
    worktreeId?: string
  }>(
    'agent.launch',
    {
      agent: plan.agent,
      target,
      surface: 'terminal',
      presentation: 'background',
      paneKey: reserved,
      ...(plan.prompt ? { prompt: { text: plan.prompt, delivery: 'submit' } } : {}),
      ...(placement.kind === 'existing' && placement.cwd ? { cwd: placement.cwd } : {})
    },
    180_000
  )
  if (launched.outcome.kind !== 'terminal' || !launched.outcome.handle) {
    refuse(`O app abriu o agente fora de um terminal (${launched.outcome.kind}).`)
  }
  return {
    handle: launched.outcome.handle!,
    paneKey: launched.outcome.paneKey ?? reserved,
    worktreeId: launched.worktreeId ?? null
  }
}

function recordFront(plan: OpenPlan, launched: Launched): void {
  const placement = plan.placement
  const tabId = launched.paneKey.split(':')[0]!
  if (placement.kind === 'new-worktree') {
    if (placement.frontName && launched.worktreeId) {
      setArcoFrontName(launched.worktreeId, placement.frontName)
    }
    return
  }
  const join = placement.join
  if (!join) {
    return
  }
  if ('newName' in join) {
    setArcoFrontName(tabId, join.newName)
    return
  }
  setArcoTabFront(tabId, join.id)
  setArcoFrontName(join.id, join.name)
}

export function openedMessage(plan: OpenPlan): string {
  const front = plan.frontName ? ` na frente "${plan.frontName}"` : ''
  const idle =
    !plan.prompt && plan.agent !== 'shell'
      ? ' Sem prompt: o agente abre parado e só começa quando receber uma mensagem.'
      : ''
  return `Sessão ${plan.agent} criada${front}.${idle}`
}

export function makeSessionOpenRoute(call: ArcoRuntimeCall = arcoRuntimeCall): ArcoRoute {
  return async (given, caller): Promise<ArcoAnswer> => {
    // Before the read: mapping a board project can register its directory as a repo.
    const mapped = await projectRepo(given)
    if ('error' in mapped) {
      return { ok: false, message: mapped.error }
    }
    const view = await readArcoView(caller, call)
    const repoId = mapped.repoId
    const payload = repoId
      ? {
          ...given,
          project:
            view.worktrees.find((worktree) => worktree.repoId === repoId)?.projectId ??
            `repo:${repoId}`
        }
      : given
    const planned = planSessionOpen(view, payload, caller)
    if ('error' in planned) {
      return { ok: false, message: planned.error }
    }
    const plan = planned.plan
    const todo = typeof payload.todo === 'string' ? payload.todo.trim() : ''
    let tie: Awaited<ReturnType<ArcoSessionTodoLinker>> | null = null
    if (todo) {
      if (!todoLinker) {
        return {
          ok: false,
          message: 'O quadro de tarefas ainda não está no Arco 4: abra a sessão sem todo.'
        }
      }
      tie = await todoLinker({ todo, force: payload.force === true, caller })
      if ('error' in tie) {
        return { ok: false, message: tie.error }
      }
    }
    const name = plan.name ?? (tie && 'title' in tie ? tie.title : null)
    const launched = await launch(
      plan,
      call,
      name,
      callerParentWorkspace(view.panes, caller.sessionId)
    )
    setArcoPaneFacts(launched.paneKey, { agent: plan.agent, ...(name ? { name } : {}) })
    recordFront(plan, launched)
    if (name && plan.agent !== 'shell') {
      await call('terminal.rename', { terminal: launched.handle, title: name }).catch(
        () => undefined
      )
    }
    const ref = arcoPaneRefFor(launched.paneKey)
    if (tie && 'commit' in tie) {
      const tied = await tie.commit({
        paneKey: launched.paneKey,
        agent: plan.agent,
        projectId: plan.project.id,
        name
      })
      return {
        ok: true,
        message: tied.message,
        data: { ...tied.data, sessionId: launched.paneKey, ref }
      }
    }
    return { ok: true, message: openedMessage(plan), data: { ref, sessionId: launched.paneKey } }
  }
}
