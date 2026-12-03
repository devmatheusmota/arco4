// `orca front close`: a front closes itself, or another one by name or id. The checks run first and
// the answer goes back to the caller; main does the close a moment later, so the terminal that
// asked (which the close stops) has its answer before it goes. Orca's own `worktree rm` still
// refuses to stop the terminal running it: this is the one path that may.
import { frontLabel } from '../../shared/arco-board/front-label'
import { tabMatchesReference } from '../../shared/arco-board/front-reference'
import {
  findFront,
  readBoardFronts,
  readFrontTerminals,
  type BoardFront,
  type FrontTerminal
} from './board-fronts'
import type { BoardCaller } from './board-route-runner'
import { orcaRuntimeCall, type OrcaRuntimeCall } from './orca-runtime-call'

export type FrontCloseResult =
  | { ok: true; message: string; data: { kind: 'worktree' | 'tab'; front: string; path: string } }
  | { ok: false; message: string }

type Target =
  | { kind: 'worktree'; front: BoardFront }
  | { kind: 'tab'; front: BoardFront; terminal: string; label: string }

// Long enough for the answer to leave the socket and the CLI to print it.
const CLOSE_DELAY_MS = 500

const refuse = (message: string): FrontCloseResult => ({ ok: false, message })

async function callerTab(
  front: BoardFront,
  paneKey: string,
  call: OrcaRuntimeCall
): Promise<Target | string> {
  const resolved = await call<{ terminal: Partial<FrontTerminal> }>('terminal.resolvePane', {
    paneKey,
    worktreeId: front.id
  }).catch(() => null)
  const handle = resolved?.terminal.handle
  if (!handle) {
    return 'O terminal desta aba não está mais aberto no app.'
  }
  return { kind: 'tab', front, terminal: handle, label: resolved.terminal.title ?? front.path }
}

/** A tab on a project's own folder, by its handle, its tab id (or the start the app copies) or its (unique) title. */
async function namedTab(
  fronts: readonly BoardFront[],
  ref: string,
  call: OrcaRuntimeCall
): Promise<Target | string> {
  const terminals = await readFrontTerminals(call)
  const wanted = ref.trim().toLowerCase()
  const rows = terminals.filter(
    (row) =>
      row.handle === ref.trim() ||
      tabMatchesReference(row.tabId, ref) ||
      row.title?.trim().toLowerCase() === wanted ||
      row.paneTitle?.trim().toLowerCase() === wanted
  )
  // The panes of one split tab are one front.
  const matches = [...new Map(rows.map((row) => [row.tabId ?? row.handle, row])).values()]
  if (matches.length > 1) {
    return `"${ref}" é o nome de ${matches.length} abas; passe o id da frente (orca worktree list) ou o handle da aba (orca terminal list).`
  }
  const row = matches[0]
  const front = row ? fronts.find((item) => item.id === row.worktreeId) : undefined
  if (!row || !front) {
    return `Nenhuma frente "${ref}". Veja as frentes com orca worktree list e as abas com orca terminal list.`
  }
  return front.isMainWorktree
    ? { kind: 'tab', front, terminal: row.handle, label: row.title ?? ref }
    : { kind: 'worktree', front }
}

async function resolveTarget(
  ref: string,
  caller: BoardCaller,
  fronts: readonly BoardFront[],
  call: OrcaRuntimeCall
): Promise<Target | string> {
  const wanted = ref.trim()
  if (!wanted || wanted === 'current' || wanted === 'atual') {
    const id = caller.worktreeId?.trim()
    const front = id ? fronts.find((item) => item.id === id) : undefined
    if (!front) {
      return 'Sem frente neste terminal: rode o comando dentro da frente, ou passe o nome ou o id dela.'
    }
    if (!front.isMainWorktree) {
      return { kind: 'worktree', front }
    }
    const paneKey = caller.paneKey?.trim()
    return paneKey ? callerTab(front, paneKey, call) : 'Sem aba do app neste terminal.'
  }
  const found = findFront(fronts, wanted)
  if ('front' in found && !found.front.isMainWorktree) {
    return { kind: 'worktree', front: found.front }
  }
  // A project's own folder is not a front: its tabs are, by name.
  return namedTab(fronts, wanted, call)
}

async function uncommitted(front: BoardFront, call: OrcaRuntimeCall): Promise<number> {
  const status = await call<{ entries?: unknown[] }>('git.status', { worktree: `id:${front.id}` })
  return status.entries?.length ?? 0
}

function closeLater(target: Target, force: boolean, call: OrcaRuntimeCall): void {
  setTimeout(() => {
    const closing =
      target.kind === 'tab'
        ? call('terminal.closeTab', { terminal: target.terminal })
        : call(
            'worktree.rm',
            {
              worktree: `id:${target.front.id}`,
              force,
              // The caller's own pane is among those stopped, by design.
              allowUnverifiedPtyStop: true,
              waitForBackgroundRemoval: true
            },
            180_000
          )
    closing.catch((error: unknown) => {
      console.error(`[arco-board] the front ${target.front.id} did not close`, error)
    })
  }, CLOSE_DELAY_MS)
}

export async function closeFront(
  params: { front?: string; force?: boolean },
  caller: BoardCaller,
  call: OrcaRuntimeCall = orcaRuntimeCall
): Promise<FrontCloseResult> {
  const force = params.force === true
  const fronts = await readBoardFronts(call)
  const target = await resolveTarget(params.front ?? '', caller, fronts, call)
  if (typeof target === 'string') {
    return refuse(target)
  }
  const { front } = target
  if (target.kind === 'tab') {
    closeLater(target, force, call)
    return {
      ok: true,
      message: `fechando a aba ${target.label}`,
      data: { kind: 'tab', front: front.id, path: front.path }
    }
  }
  const label = frontLabel({ id: front.id, name: front.displayName })
  if (!force) {
    const changed = await uncommitted(front, call)
    if (changed > 0) {
      return refuse(
        `A frente ${label} tem mudança não comitada em ${changed} arquivo(s) (${front.path}). Comite ou guarde antes, ou feche com --force, que apaga essas mudanças.`
      )
    }
  }
  closeLater(target, force, call)
  return {
    ok: true,
    message: `fechando a frente ${label}: a pane fecha e a worktree ${front.path} sai em instantes`,
    data: { kind: 'worktree', front: front.id, path: front.path }
  }
}
