// `orca automations watch-pr <Azure DevOps PR link>`: the PR is read now, so a bad link or a refused
// token answers at once, and what it looks like now is the line its news is measured from.
import { adoPullRequestSnapshot } from '../../shared/arco-board/ado-pull-request-news'
import { parseAdoPullRequestUrl } from '../../shared/arco-board/ado-pull-request-review'
import { ADO_PR_PANE_WATCH_LIMITS } from '../../shared/arco-board/ado-pr-pane-watch'
import { readAdoPullRequestReview } from './ado-pull-request-review-read'
import { readyArcoBoard, type BoardCaller } from './board-route-runner'

export type AdoPrWatchParams = { url?: string; until?: string; prompt?: string }

export type AdoPrWatchResult =
  | { ok: true; message: string; data: { id: string; until: string } }
  | { ok: false; message: string }

const refuse = (message: string): AdoPrWatchResult => ({
  ok: false,
  message: `watch-pr: ${message}`
})

export async function openAdoPrPaneWatch(
  params: AdoPrWatchParams,
  caller: BoardCaller
): Promise<AdoPrWatchResult> {
  const worktreeId = caller.worktreeId?.trim()
  const paneKey = caller.paneKey?.trim()
  if (!worktreeId || !paneKey) {
    return refuse('rode dentro de uma pane do Orca; a novidade volta para ela.')
  }
  const ref = parseAdoPullRequestUrl(params.url ?? '')
  if (!ref) {
    return refuse(
      'use o link do PR: https://dev.azure.com/<org>/<projeto>/_git/<repo>/pullrequest/<id>'
    )
  }
  const until = Date.parse(params.until ?? '')
  if (!Number.isFinite(until) || until <= Date.now()) {
    return refuse('o prazo precisa estar no futuro.')
  }
  const prompt = params.prompt?.trim() ?? ''
  if (prompt.length > ADO_PR_PANE_WATCH_LIMITS.prompt) {
    return refuse(`o --prompt passa de ${ADO_PR_PANE_WATCH_LIMITS.prompt} caracteres.`)
  }
  const review = await readAdoPullRequestReview(ref).catch(() => null)
  if (!review) {
    return refuse(
      `não consegui ler o PR !${ref.id}: confira o link e o token do Azure DevOps (AZURE_DEVOPS_PAT).`
    )
  }
  if (review.state !== 'active') {
    return refuse(
      `o PR !${ref.id} já está ${review.state === 'completed' ? 'concluído' : 'abandonado'}.`
    )
  }
  const board = await readyArcoBoard()
  const added = board.prWatches.add({
    ref,
    worktreeId,
    paneKey,
    createdAt: Date.now(),
    until,
    prompt: prompt || null,
    baseline: adoPullRequestSnapshot(review)
  })
  if (typeof added === 'string') {
    return refuse(`${added}.`)
  }
  const at = new Date(until).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  return {
    ok: true,
    message: `vigiando o PR !${ref.id} (${ref.repository}) até ${at}: a primeira novidade (thread, voto, estado) ou o prazo chega nesta pane pela caixa de mensagens (orca orchestration check)`,
    data: { id: added.id, until: new Date(until).toISOString() }
  }
}
