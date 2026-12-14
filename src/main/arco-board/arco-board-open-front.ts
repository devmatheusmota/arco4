// "Open a front" from a task: Orca's own agent.launch, the way `orca worktree create --agent` does,
// in a worktree of its own or a tab of the project's folder; then the task is tied to that front
// (todo/link) and, as Arco 3's task session did, moves to its kind's start stage.
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import type {
  ArcoBoardOpenFrontRequest,
  ArcoBoardOpenFrontResult
} from '../../shared/arco-board/arco-board-ipc-types'
import { ARCO_BOARD_FRONT_AGENTS } from '../../shared/arco-board/arco-board-ipc-types'
import { normalizeTodoKind, resolveTodoStatusForKind } from '../../shared/arco-board/task-kinds'
import type { ArcoBoard } from './arco-board'
import { boardRepoRuntime } from './arco-board-repo-runtime'
import { readBoardFronts } from './board-fronts'
import { runBoardRoute } from './board-route-runner'
import { ensureOrcaFolder, isGitCheckout } from './orca-project-bridge'
import { orcaRuntimeCall, type OrcaRuntimeCall } from './orca-runtime-call'

const FRONT_NAME_MAX = 40
const ASIDE_NAMES = { chase: 'Cobrar', contest: 'Contestar' } as const

/** Arco 3's session name: the title cut at 40 characters. */
export function frontNameFromTitle(title: string): string {
  const clean = title.trim()
  return clean.length > FRONT_NAME_MAX ? `${clean.slice(0, FRONT_NAME_MAX - 1)}…` : clean
}

type Launched = {
  outcome: { kind: string; handle?: string; paneKey?: string }
  worktreeId?: string
}

function refusal(message: string): ArcoBoardOpenFrontResult {
  return { ok: false, message }
}

export async function openFrontFromTask(
  board: ArcoBoard,
  request: ArcoBoardOpenFrontRequest,
  call: OrcaRuntimeCall = orcaRuntimeCall
): Promise<ArcoBoardOpenFrontResult> {
  if (!ARCO_BOARD_FRONT_AGENTS.includes(request.agent)) {
    return refusal(`Agente desconhecido: ${String(request.agent)}`)
  }
  const todo = board.store.getTodo(request.todoId)
  if (!todo) {
    return refusal('A tarefa não está mais no quadro.')
  }
  // A session about the task, not on it: the task keeps its front, its stage and its project.
  const aside =
    request.purpose === 'chase' || request.purpose === 'contest'
      ? ASIDE_NAMES[request.purpose]
      : null
  const home = request.home === true || (aside !== null && !todo.projectId)
  const project = home ? null : (todo.projectId ?? request.projectId)
  if (!home && !project) {
    return refusal('Escolha o projeto onde a frente abre.')
  }
  const repos = boardRepoRuntime()
  if (!repos) {
    return refusal('O app ainda não terminou de subir; tente de novo em instantes.')
  }
  // Before anything opens, so a task another open front holds leaves no orphan front behind.
  if (!aside) {
    const free = await runBoardRoute('todo/link', { ref: todo.id, check: true }, {}, { call })
    if (!free.ok) {
      return refusal(free.message)
    }
  }
  const ensured = project
    ? await board.ensureOrcaProject(project, repos)
    : await ensureOrcaFolder(homedir(), 'Pasta pessoal', repos)
  if (!ensured.ok) {
    return refusal(ensured.message)
  }
  const name = frontNameFromTitle(aside ? `${aside}: ${todo.title}` : todo.title)
  let target: Record<string, unknown>
  const ownWorktree =
    request.worktree === 'new' && !home && !aside && (await isGitCheckout(ensured.path))
  if (ownWorktree) {
    target = {
      kind: 'create-worktree',
      create: {
        repo: `id:${ensured.repoId}`,
        name,
        activate: false,
        ...(request.parentWorktreeId ? { parentWorktree: `id:${request.parentWorktreeId}` } : {})
      }
    }
  } else {
    const fronts = await readBoardFronts(call)
    const root = fronts.find((front) => front.repoId === ensured.repoId && front.isMainWorktree)
    if (!root) {
      return refusal('O projeto não tem a pasta dele aberta no app.')
    }
    target = { kind: 'existing', worktree: `id:${root.id}` }
  }
  const prompt = request.prompt.trim()
  const reserved = `${randomUUID()}:${randomUUID()}`
  let launched: Launched
  try {
    launched = await call<Launched>(
      'agent.launch',
      {
        agent: request.agent,
        target,
        surface: 'terminal',
        presentation: 'background',
        paneKey: reserved,
        ...(prompt ? { prompt: { text: prompt, delivery: 'submit' } } : {})
      },
      180_000
    )
  } catch (error) {
    return refusal(error instanceof Error ? error.message : 'A frente não abriu.')
  }
  const handle = launched.outcome.handle
  const worktreeId = launched.worktreeId
  if (launched.outcome.kind !== 'terminal' || !handle || !worktreeId) {
    return refusal(`O app abriu o agente fora de um terminal (${launched.outcome.kind}).`)
  }
  const paneKey = launched.outcome.paneKey ?? reserved
  await call('terminal.rename', { terminal: handle, title: name }).catch(() => undefined)
  if (aside) {
    return { ok: true, paneKey, worktreeId, todo }
  }
  const tied = await runBoardRoute(
    'todo/link',
    { ref: todo.id, worktreeId, paneKey, agent: request.agent, force: true },
    {},
    { source: 'ui', call }
  )
  if (!tied.ok) {
    return refusal(`A frente abriu, mas a tarefa não ficou ligada a ela: ${tied.message}`)
  }
  const start = resolveTodoStatusForKind('in_progress', normalizeTodoKind(todo.kind))
  if (start) {
    board.store.setStatus(todo.id, start, 'ui')
  }
  return { ok: true, paneKey, worktreeId, todo: board.store.getTodo(todo.id) }
}
