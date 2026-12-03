// session/close, group/close and session/rename, with Arco 3's refusals and answers. A front of the
// project tree is its tabs; a worktree front is an Orca workspace whose worktree goes with it.
import { access } from 'node:fs/promises'
import { forgetArcoFront, setArcoPaneFacts } from '../panes/arco-pane-registry'
import { isExplicitPaneRef, normalizePaneRef } from '../panes/arco-pane-ref'
import { arcoRuntimeCall, type ArcoRuntimeCall } from '../runtime/arco-runtime-call'
import type { ArcoAnswer, ArcoCaller, ArcoRoute } from '../server/arco-routes'
import { readArcoView } from './arco-orca-snapshot'
import { matchFront, matchPane } from './arco-session-match'
import type { ArcoFront, ArcoPane, ArcoView } from './arco-session-types'

const SELF_CLOSE_DELAY_MS = 400

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

function panesOf(view: ArcoView, front: ArcoFront): ArcoPane[] {
  return view.panes.filter((pane) => pane.front.id === front.id)
}

function resolvePane(view: ArcoView, wanted: string, caller: ArcoCaller) {
  const match = matchPane(view, wanted, caller)
  if ('orphanId' in match) {
    return { error: `A sessão ${match.orphanId.slice(0, 8)} não está aberta neste perfil.` }
  }
  return match
}

export function makeSessionCloseRoute(call: ArcoRuntimeCall = arcoRuntimeCall): ArcoRoute {
  return async (payload, caller): Promise<ArcoAnswer> => {
    const wanted = text(payload.target)
    if (!wanted) {
      return { ok: false, message: 'Informe o pane de destino.' }
    }
    const view = await readArcoView(caller, call)
    const match = resolvePane(view, wanted, caller)
    if ('error' in match) {
      return { ok: false, message: match.error }
    }
    const pane = match.pane
    const ref = pane.row.ref
    if (caller.sessionId && pane.row.id === caller.sessionId) {
      return {
        ok: false,
        message: `${ref} é este pane. Feche-o pela interface, ou peça a outro pane: arco session send ${ref} "fecha o ${ref}".`
      }
    }
    const front = pane.front
    const others = panesOf(view, front).filter((item) => item.row.id !== pane.row.id)
    await call('terminal.close', { terminal: pane.terminal.handle })
    const data = { sessionId: pane.row.id, ref, worktree: null, groupId: front.id }
    if (others.length > 0) {
      return { ok: true, message: `Fechando ${ref}. A frente segue aberta.`, data }
    }
    if (front.kind === 'worktree') {
      return {
        ok: true,
        message: `Fechando ${ref}. A frente "${front.name}" ficou sem panes e segue aberta, com a worktree ${front.worktree} no disco. Para fechá-la: arco group close ${front.id.slice(0, 8)}`,
        data: { ...data, groupEmpty: true }
      }
    }
    return {
      ok: true,
      message: `Fechando ${ref}. Era o único pane da frente "${front.name}", que fecha junto.`,
      data: { ...data, groupEmpty: true }
    }
  }
}

function notFound(target: string): string {
  if (isExplicitPaneRef(target)) {
    return `Nenhuma sessão do Arco com a referência ${normalizePaneRef(target)}, e nenhuma frente com esse nome. Veja as frentes abertas com arco group list.`
  }
  return `Nenhuma frente nem sessão do Arco atende por "${target}". Veja as frentes abertas com arco group list.`
}

async function closeFront(front: ArcoFront, panes: ArcoPane[], call: ArcoRuntimeCall) {
  if (front.kind === 'worktree') {
    const worktree = `id:${front.worktreeId}`
    await call('terminal.closeAll', { worktree }).catch(() => undefined)
    await call(
      'worktree.rm',
      { worktree, force: true, deleteBranch: false, waitForBackgroundRemoval: true },
      60_000
    )
    forgetArcoFront(front.worktreeId, [])
    return
  }
  const tabs = new Map(panes.map((pane) => [pane.terminal.tabId, pane.terminal.handle]))
  for (const handle of tabs.values()) {
    await call('terminal.closeTab', { terminal: handle })
  }
  forgetArcoFront(front.id, [...tabs.keys()])
}

function closedMessage(front: ArcoFront, what: string, state: string, failure: string): string {
  const head = `Frente "${front.name}" fechada: ${what}`
  if (front.kind !== 'worktree') {
    return `${head}. Nada sai do disco.`
  }
  if (state === 'removed') {
    return `${head}, e a worktree ${front.worktree} saiu do disco.`
  }
  if (state === 'unknown') {
    return `${head}, mas não consegui conferir se a worktree ${front.worktree} saiu do disco: ${failure}`
  }
  return `${head}, mas a worktree ${front.worktree} ficou no disco em ${front.worktreePath}, ainda registrada no git. Para removê-la: git -C ${front.repoPath} worktree remove --force ${front.worktreePath}`
}

export function makeGroupCloseRoute(call: ArcoRuntimeCall = arcoRuntimeCall): ArcoRoute {
  return async (payload, caller): Promise<ArcoAnswer> => {
    const target = text(payload.target)
    const view = await readArcoView(caller, call)
    const match = matchFront(view, target, caller)
    if ('error' in match) {
      return { ok: false, message: match.error }
    }
    if ('none' in match) {
      return { ok: false, message: notFound(target) }
    }
    const front = match.front
    const panes = panesOf(view, front)
    const what = panes.length
      ? `${panes.length} sessão(ões)`
      : 'nenhuma sessão, a frente estava vazia'
    if (front.kind === 'worktree' && payload.confirmed !== true) {
      return {
        ok: false,
        message: `A frente "${front.name}" tem worktree própria (${front.worktree}) e fechá-la apaga ela com --force, alterações não commitadas incluídas. Repita com --yes se for isso mesmo.`
      }
    }
    const base = { groupId: front.id, name: front.name, panes: panes.length }
    const worktreeOf = (state: string) =>
      front.kind === 'worktree' ? { id: front.worktree, path: front.worktreePath, state } : null
    if (caller.sessionId && panes.some((pane) => pane.row.id === caller.sessionId)) {
      // The caller sits in this front: answer before its own pane goes.
      setTimeout(() => {
        closeFront(front, panes, call).catch((error) =>
          console.warn('[arco] closing the caller front failed', error)
        )
      }, SELF_CLOSE_DELAY_MS).unref()
      const leaving =
        front.kind === 'worktree'
          ? ` A worktree ${front.worktree} ainda está saindo do disco; confira com arco group list.`
          : ''
      return {
        ok: true,
        message: `Fechando "${front.name}": ${what}.${leaving}`,
        data: { ...base, worktree: worktreeOf('pending') }
      }
    }
    let state = 'removed'
    let failure = ''
    try {
      await closeFront(front, panes, call)
      const onDisk = front.worktreePath
        ? await access(front.worktreePath).then(
            () => true,
            () => false
          )
        : false
      if (onDisk) {
        state = 'left'
      }
    } catch (error) {
      state = 'unknown'
      failure = error instanceof Error ? error.message : String(error)
    }
    return {
      ok: true,
      message: closedMessage(front, what, state, failure),
      data: { ...base, worktree: worktreeOf(state) }
    }
  }
}

export function makeSessionRenameRoute(call: ArcoRuntimeCall = arcoRuntimeCall): ArcoRoute {
  return async (payload, caller): Promise<ArcoAnswer> => {
    const name = text(payload.name)
    if (!name) {
      return { ok: false, message: 'Informe o nome novo.' }
    }
    const view = await readArcoView(caller, call)
    const match = resolvePane(view, text(payload.session) || 'current', caller)
    if ('error' in match) {
      return { ok: false, message: match.error }
    }
    const pane = match.pane
    setArcoPaneFacts(pane.row.id, { name })
    const alone =
      view.panes.filter((item) => item.terminal.tabId === pane.terminal.tabId).length === 1
    await call(alone ? 'terminal.rename' : 'terminal.setPaneTitle', {
      terminal: pane.terminal.handle,
      title: name
    }).catch(() => undefined)
    return {
      ok: true,
      message: `Sessão ${pane.row.id.slice(0, 8)} renomeada para "${name}".`,
      data: { sessionId: pane.row.id, ref: pane.row.ref, name }
    }
  }
}
