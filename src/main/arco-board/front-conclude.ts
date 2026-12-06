// Concluding a front: when its task goes to done (or he presses Conclude), a clean and pushed front
// is asked to run the handoff skill as for "mata a frente"; the skill writes the note and closes it.
// A front with no agent left is closed here, since nothing in it can be lost.
import { frontLabel } from '../../shared/arco-board/front-label'
import type { TodoItem } from '../../shared/arco-board/task-types'
import { frontAgentTerminal, readBoardFronts, readFrontTerminals } from './board-fronts'
import { closeFront } from './front-close'
import { orcaRuntimeCall, type OrcaRuntimeCall } from './orca-runtime-call'

export type FrontConcludeResult = { ok: boolean; message: string }

const refuse = (message: string): FrontConcludeResult => ({ ok: false, message })

/** Null when nothing in the worktree would be lost by removing it; else why not. */
async function unsavedWork(worktreeId: string, call: OrcaRuntimeCall): Promise<string | null> {
  const worktree = `id:${worktreeId}`
  const [status, upstream] = await Promise.all([
    call<{ entries?: unknown[] }>('git.status', { worktree }),
    call<{ hasUpstream?: boolean; ahead?: number }>('git.upstreamStatus', { worktree })
  ])
  const changed = status.entries?.length ?? 0
  if (changed > 0) {
    return `mudança sem commit em ${changed} arquivo(s)`
  }
  if (!upstream.hasUpstream) {
    return 'a branch nunca foi enviada ao remoto'
  }
  return (upstream.ahead ?? 0) > 0 ? `${upstream.ahead} commit(s) sem push` : null
}

export async function concludeFront(
  todo: TodoItem,
  call: OrcaRuntimeCall = orcaRuntimeCall
): Promise<FrontConcludeResult> {
  const owner = todo.session
  if (!owner?.id) {
    return refuse('A tarefa não está numa frente.')
  }
  const front = (await readBoardFronts(call)).find((entry) => entry.id === owner.id)
  if (!front || front.isArchived) {
    return refuse('A frente desta tarefa não está aberta.')
  }
  const label = frontLabel(owner) || front.displayName || front.path
  // A tab on the project's own folder leaves the folder behind: no worktree is removed.
  if (!front.isMainWorktree) {
    const unsaved = await unsavedWork(front.id, call)
    if (unsaved) {
      return refuse(`A frente ${label} não foi concluída: ${unsaved}.`)
    }
  }
  const handle = frontAgentTerminal(await readFrontTerminals(call), owner.id, owner.tabId)
  if (!handle) {
    const closed = await closeFront({ front: owner.tabId ?? owner.id }, {}, call)
    return closed.ok
      ? { ok: true, message: `Sem agente na frente ${label}: fechada direto, nada se perde.` }
      : refuse(closed.message)
  }
  await call('orchestration.send', {
    to: handle,
    from: 'arco-board',
    subject: `Concluir a frente: ${todo.title}`,
    body: [
      `A tarefa ${todo.id.slice(0, 8)} foi concluída no Arco e a frente está limpa e com tudo pushado.`,
      'Rode a skill handoff como num pedido de "mata a frente": grave o bloco na nota da tarefa, confira o status e feche com orca front close.'
    ].join('\n')
  })
  return { ok: true, message: `Pedi o handoff à frente ${label}; ela fecha quando ele terminar.` }
}
