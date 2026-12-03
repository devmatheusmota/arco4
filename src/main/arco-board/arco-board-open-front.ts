// "Open a front" from a task: the agent starts through Orca's own agent.launch, in a workspace of
// its own or as a tab in the project's folder, with the task as its first prompt; then the task is
// bound to the new pane and moved to its kind's start stage, as Arco 3's task session did.
import { randomUUID } from 'node:crypto'
import type {
  ArcoBoardOpenFrontRequest,
  ArcoBoardOpenFrontResult
} from '../../shared/arco-board/arco-board-ipc-types'
import { ARCO_BOARD_FRONT_AGENTS } from '../../shared/arco-board/arco-board-ipc-types'
import { normalizeTodoKind, resolveTodoStatusForKind } from '../../shared/arco-board/task-kinds'
import type { AgentLaunchParams } from '../../shared/rpc-contract/agent-launch/agent-launch-params'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { ArcoBoard } from './arco-board'
import { sameCwd } from './board-project-resolution'

const FRONT_NAME_MAX = 40
const WORKTREE_NAME_MAX = 40

/** Arco 3's session name: the title cut at 40 characters. */
export function frontNameFromTitle(title: string): string {
  const clean = title.trim()
  return clean.length > FRONT_NAME_MAX ? `${clean.slice(0, FRONT_NAME_MAX - 1)}…` : clean
}

/** `[TASK] Leitor de gabarito` -> `leitor-de-gabarito`: the bucket goes, the rest becomes a slug. */
export function worktreeNameFromTitle(title: string): string {
  const slug = title
    .replace(/^\s*\[[^\]]*\]\s*/, '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, WORKTREE_NAME_MAX)
    .replace(/-+$/, '')
  return slug || 'frente'
}

function worktreePath(worktreeId: string): string | undefined {
  const at = worktreeId.indexOf('::')
  return at === -1 ? undefined : worktreeId.slice(at + 2)
}

function failed(error: unknown): ArcoBoardOpenFrontResult {
  const message = error instanceof Error ? error.message : String(error)
  return { ok: false, message: `A frente não abriu: ${message.slice(0, 240)}` }
}

async function projectRootWorktree(
  runtime: OrcaRuntimeService,
  repoId: string,
  path: string
): Promise<string | null> {
  const { worktrees } = await runtime.listManagedWorktrees(`id:${repoId}`, 500)
  const root =
    worktrees.find((worktree) => worktree.git?.isMainWorktree) ??
    worktrees.find((worktree) => sameCwd(worktree.path, path))
  return root?.id ?? null
}

export async function openFrontFromTask(
  board: ArcoBoard,
  runtime: OrcaRuntimeService,
  request: ArcoBoardOpenFrontRequest
): Promise<ArcoBoardOpenFrontResult> {
  if (!ARCO_BOARD_FRONT_AGENTS.includes(request.agent)) {
    return { ok: false, message: `Agente desconhecido: ${String(request.agent)}` }
  }
  const todo = board.store.getTodo(request.todoId)
  if (!todo) {
    return { ok: false, message: 'A tarefa não está mais no quadro.' }
  }
  // Before anything opens, so a refusal leaves no orphan pane.
  const claim = board.claimTodoForSession(todo.id, false)
  if ('error' in claim) {
    return { ok: false, message: claim.error }
  }
  const projectRef = todo.projectId ?? request.projectId
  if (!projectRef) {
    return { ok: false, message: 'Escolha o projeto onde a frente abre.' }
  }
  const project = await board.ensureOrcaProject(projectRef, runtime)
  if (!project.ok) {
    return { ok: false, message: project.message }
  }
  const name = frontNameFromTitle(todo.title)
  try {
    let target: AgentLaunchParams['target']
    if (request.worktree === 'new') {
      target = {
        kind: 'create-worktree',
        create: {
          repo: `id:${project.repoId}`,
          name: worktreeNameFromTitle(todo.title),
          activate: false
        }
      }
    } else {
      const rootId = await projectRootWorktree(runtime, project.repoId, project.path)
      if (!rootId) {
        return {
          ok: false,
          message: `O projeto "${project.project.name}" não tem a pasta dele aberta no app.`
        }
      }
      target = { kind: 'existing', worktree: `id:${rootId}` }
    }
    const { launchAgentOnHost } = await import('../runtime/rpc/methods/agent-launch/agent-launch')
    const reserved = `${randomUUID()}:${randomUUID()}`
    const prompt = request.prompt.trim()
    const launched = await launchAgentOnHost(
      {
        agent: request.agent,
        target,
        surface: 'terminal',
        presentation: 'background',
        paneKey: reserved,
        ...(prompt ? { prompt: { text: prompt, delivery: 'submit' } } : {})
      },
      { runtime, caller: { kind: 'local-cli' } }
    )
    if (launched.outcome.kind !== 'terminal') {
      return { ok: false, message: 'O agente abriu fora de um terminal.' }
    }
    const handle = launched.outcome.handle
    const paneKey = launched.outcome.paneKey ?? runtime.getTerminalPaneKey(handle) ?? reserved
    await runtime.renameTerminal(handle, name).catch(() => undefined)
    const now = Date.now()
    const projectId = project.project.id
    const cwd = worktreePath(launched.worktreeId)
    board.bindTodoToSession(
      todo.id,
      {
        id: paneKey,
        projectId,
        agent: request.agent,
        name,
        ...(cwd ? { cwd } : {}),
        linkedAt: now
      },
      { projectId, terminalId: paneKey, agent: request.agent, startedAt: now }
    )
    const start = resolveTodoStatusForKind('in_progress', normalizeTodoKind(todo.kind))
    if (start) {
      board.store.setStatus(todo.id, start, 'ui')
    }
    return {
      ok: true,
      paneKey,
      worktreeId: launched.worktreeId,
      todo: board.store.getTodo(todo.id)
    }
  } catch (error) {
    return failed(error)
  }
}
