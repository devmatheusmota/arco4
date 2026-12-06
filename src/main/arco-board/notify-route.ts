// `orca todo notify <texto>`: what a quiet automation (the scheduled sync) says only when something
// came in. The notice shows even in a front whose notifications he muted: it was asked for.
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { postBoardNotice } from './board-notices'
import { text, type BoardRouteContext, type BoardRouteDeps } from './todo-add-route'
import { handleTodoCurrent } from './todo-front-routes'
import { failure, type BoardRouteResult } from './todo-request-checks'

const LIMITS = { title: 80, body: 400 } as const

export function handleNotify(
  params: Record<string, unknown>,
  ctx: BoardRouteContext,
  deps: BoardRouteDeps
): BoardRouteResult {
  const body = text(params.text).replace(/\s+/g, ' ')
  if (!body) {
    return failure('orca todo notify: informe o texto do aviso')
  }
  if (body.length > LIMITS.body) {
    return failure(`orca todo notify: o aviso passa de ${LIMITS.body} caracteres`)
  }
  const current = ctx.callerSessionId ? handleTodoCurrent(ctx, deps) : null
  const todo = current?.ok && isJsonRecord(current.data) ? current.data.todo : null
  const taskTitle = isJsonRecord(todo) && typeof todo.title === 'string' ? todo.title : ''
  const title = (text(params.title) || taskTitle || 'Arco').slice(0, LIMITS.title)
  const shown = postBoardNotice({
    title,
    body,
    worktreeId: text(ctx.callerSessionId) || null,
    paneKey: text(ctx.callerPaneKey) || null
  })
  return shown
    ? { ok: true, message: 'aviso mostrado' }
    : failure('orca todo notify: nenhuma janela do Arco aberta para mostrar o aviso')
}
