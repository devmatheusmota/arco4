// `orca todo ask`: a front's agent files an ok request; the answer comes back through the board page.
import { parseApprovalAsk, type ArcoApprovalRequest } from '../../shared/arco-board/approval-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import type { ApprovalQueue } from './approval-queue'
import { text, type BoardRouteContext, type BoardRouteDeps } from './todo-add-route'
import { handleTodoCurrent } from './todo-front-routes'
import { failure, type BoardRouteResult } from './todo-request-checks'

type ApprovalDeps = BoardRouteDeps & { approvals?: ApprovalQueue }

const NO_QUEUE = 'A fila de aprovação não abriu neste app.'

export function handleApprovalAsk(
  params: Record<string, unknown>,
  ctx: BoardRouteContext,
  deps: ApprovalDeps
): BoardRouteResult {
  const worktreeId = text(ctx.callerSessionId)
  if (!worktreeId) {
    return failure(
      'orca todo ask: rode dentro de uma frente; a resposta volta para o terminal que pediu.'
    )
  }
  if (!deps.approvals) {
    return failure(NO_QUEUE)
  }
  const ask = parseApprovalAsk(params)
  if ('error' in ask) {
    return failure(`orca todo ask: ${ask.error}`)
  }
  const current = handleTodoCurrent(ctx, deps)
  const todo = current.ok && isJsonRecord(current.data) ? current.data.todo : null
  const task = isJsonRecord(todo) ? todo : null
  const request = deps.approvals.ask({
    ...ask,
    front: { worktreeId, paneKey: text(ctx.callerPaneKey) || null },
    taskId: typeof task?.id === 'string' ? task.id : null,
    taskTitle: typeof task?.title === 'string' ? task.title : null
  })
  return { ok: true, data: { request } }
}

/** The caller front's asks: pending first, then its answered ones, newest first. */
export function handleApprovalList(ctx: BoardRouteContext, deps: ApprovalDeps): BoardRouteResult {
  if (!deps.approvals) {
    return failure(NO_QUEUE)
  }
  const front = text(ctx.callerSessionId)
  const pane = text(ctx.callerPaneKey)
  const mine = (request: ArcoApprovalRequest) =>
    !front || (request.front.worktreeId === front && (!pane || request.front.paneKey === pane))
  return { ok: true, data: { requests: deps.approvals.pending.filter(mine) } }
}

export function handleApprovalWithdraw(
  params: Record<string, unknown>,
  deps: ApprovalDeps
): BoardRouteResult {
  if (!deps.approvals) {
    return failure(NO_QUEUE)
  }
  const ref = text(params.ref)
  const request = ref ? deps.approvals.withdraw(ref) : null
  return request
    ? { ok: true, data: { request } }
    : failure(`orca todo ask cancel: nenhum pedido pendente "${ref}"`)
}
