// "Open a front" from a task: the same `session` route as the arco CLI and session_open, with the
// task as `todo`, so the launch, the pane facts and the task tie are the listener's own. On top,
// as Arco 3's task session did, the task moves to its kind's start stage.
import type {
  ArcoBoardOpenFrontRequest,
  ArcoBoardOpenFrontResult
} from '../../shared/arco-board/arco-board-ipc-types'
import { ARCO_BOARD_FRONT_AGENTS } from '../../shared/arco-board/arco-board-ipc-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { normalizeTodoKind, resolveTodoStatusForKind } from '../../shared/arco-board/task-kinds'
import { runArcoRoute } from '../arco/server/arco-routes'
import type { ArcoBoard } from './arco-board'

const FRONT_NAME_MAX = 40

/** Arco 3's session name: the title cut at 40 characters. */
export function frontNameFromTitle(title: string): string {
  const clean = title.trim()
  return clean.length > FRONT_NAME_MAX ? `${clean.slice(0, FRONT_NAME_MAX - 1)}…` : clean
}

export async function openFrontFromTask(
  board: ArcoBoard,
  request: ArcoBoardOpenFrontRequest
): Promise<ArcoBoardOpenFrontResult> {
  if (!ARCO_BOARD_FRONT_AGENTS.includes(request.agent)) {
    return { ok: false, message: `Agente desconhecido: ${String(request.agent)}` }
  }
  const todo = board.store.getTodo(request.todoId)
  if (!todo) {
    return { ok: false, message: 'A tarefa não está mais no quadro.' }
  }
  const project = todo.projectId ?? request.projectId
  if (!project) {
    return { ok: false, message: 'Escolha o projeto onde a frente abre.' }
  }
  const name = frontNameFromTitle(todo.title)
  const prompt = request.prompt.trim()
  const answer = await runArcoRoute(
    'session',
    {
      agent: request.agent,
      project,
      worktree: request.worktree,
      // A worktree of its own makes a front named after the task; the project folder gets a tab.
      ...(request.worktree === 'new' ? { group: name } : {}),
      name,
      todo: todo.id,
      ...(prompt ? { prompt } : {})
    },
    { sessionId: null, cwd: null }
  )
  if (!answer) {
    return { ok: false, message: 'O servidor do arco não subiu neste app; a frente não abre.' }
  }
  if (!answer.ok) {
    return { ok: false, message: answer.message ?? 'A frente não abriu.' }
  }
  const sessionId = isJsonRecord(answer.data) ? answer.data.sessionId : null
  if (typeof sessionId !== 'string') {
    return { ok: false, message: 'A frente abriu, mas o app não disse qual sessão.' }
  }
  const start = resolveTodoStatusForKind('in_progress', normalizeTodoKind(todo.kind))
  if (start) {
    board.store.setStatus(todo.id, start, 'ui')
  }
  return { ok: true, paneKey: sessionId, todo: board.store.getTodo(todo.id) }
}
