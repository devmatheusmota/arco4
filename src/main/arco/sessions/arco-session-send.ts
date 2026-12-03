// session_send: resolves the target pane, refuses what Arco 3 refused (no text, not running, a dialog
// open for the person), puts the sender line on top, and hands the text to the send queue, which
// holds it while the pane's composer has the person's draft.
import { arcoSendQueueFile } from '../arco-state'
import { arcoRuntimeCall, type ArcoRuntimeCall } from '../runtime/arco-runtime-call'
import { makeHeldLanesWriter, readHeldLanes } from './arco-send-queue-file'
import type { ArcoAnswer, ArcoRoute } from '../server/arco-routes'
import { readArcoView } from './arco-orca-snapshot'
import { matchPane } from './arco-session-match'
import {
  createArcoSendQueue,
  type ArcoSendQueue,
  type ComposerHold,
  type SendTarget
} from './arco-send-queue'
import type { ArcoPane } from './arco-session-types'
import { makePaneKey } from '../../../shared/workspace-layout/stable-pane-id'

const AGENTS_WITH_ARCO_MCP = new Set(['claude', 'codex', 'opencode'])

/** Arco 3's sender line: how the receiving agent answers depends on whether it loads the arco tools. */
export function withSenderLine(
  text: string,
  senderRef: string | null,
  recipientAgent: string
): string {
  if (!senderRef) {
    return text
  }
  const header = AGENTS_WITH_ARCO_MCP.has(recipientAgent)
    ? `[de ${senderRef} · responda com session_send para ${senderRef}]`
    : `[de ${senderRef} · responda com: arco session send ${senderRef} <texto>]`
  return text.includes('\n') ? `${header}\n${text}` : `${header} ${text}`
}

export function askingRefusal(ref: string, tool: string): string {
  return `O pane ${ref} está com uma pergunta aberta esperando o usuário (${tool}). Nada foi digitado: o texto entraria como resposta. Mande de novo depois que ela for respondida.`
}

export function deliveredMessage(pane: ArcoPane): string {
  const ref = pane.row.ref
  if (pane.row.agent === 'shell') {
    return `${ref}: entregue ao shell, que executa na hora.`
  }
  if (pane.row.status === 'working') {
    return `${ref}: entregue. O agente está trabalhando e lê a mensagem quando puder.`
  }
  return `${ref}: entregue.`
}

export function queuedMessage(ref: string, heldByDraft: boolean): string {
  return heldByDraft
    ? `${ref}: na fila. Há um rascunho no campo do pane, e a mensagem entra quando ele for enviado ou apagado; nada foi digitado por cima.`
    : `${ref}: na fila. O pane não aceitou texto agora, e a mensagem entra assim que aceitar.`
}

function targetOf(pane: ArcoPane): SendTarget {
  return {
    paneKey: pane.row.id,
    handle: pane.terminal.handle,
    ptyId: pane.terminal.ptyId ?? '',
    agent: pane.row.agent
  }
}

export function makeArcoSendQueue(
  holdFor: (ptyId: string) => ComposerHold,
  call: ArcoRuntimeCall = arcoRuntimeCall
): ArcoSendQueue {
  const file = arcoSendQueueFile()
  const queue = createArcoSendQueue({
    holdFor,
    ...(file ? { persist: makeHeldLanesWriter(file) } : {}),
    isAsking: async (target) => {
      const answer = await call<{ agentStatus?: { status?: string | null } }>(
        'terminal.agentStatus',
        { terminal: target.handle }
      )
      return answer.agentStatus?.status === 'permission'
    },
    write: async (target, text) => {
      const agentPane = target.agent !== 'shell'
      const answer = await call<{ send?: { accepted?: boolean } }>('terminal.send', {
        terminal: target.handle,
        text,
        enter: true,
        ...(agentPane ? { agentPrompt: true } : {}),
        client: { id: 'arco', type: 'desktop' }
      })
      return answer.send?.accepted === true
    },
    refresh: async (target) => {
      const listed = await call<{
        terminals: { handle: string; ptyId: string | null; tabId: string; leafId: string }[]
      }>('terminal.list', { includePreview: false })
      const live = listed.terminals.find(
        (terminal) => makePaneKey(terminal.tabId, terminal.leafId) === target.paneKey
      )
      return live?.ptyId ? { ...target, handle: live.handle, ptyId: live.ptyId } : null
    }
  })
  if (file) {
    void readHeldLanes(file).then((lanes) => queue.restore(lanes))
  }
  return queue
}

export function makeSessionSendRoute(
  queue: ArcoSendQueue,
  holdFor: (ptyId: string) => ComposerHold,
  call: ArcoRuntimeCall = arcoRuntimeCall
): ArcoRoute {
  return async (payload, caller): Promise<ArcoAnswer> => {
    const text = typeof payload.text === 'string' ? payload.text.trim() : ''
    if (!text) {
      return { ok: false, message: 'Sem texto para entregar.' }
    }
    const wanted = typeof payload.target === 'string' ? payload.target.trim() : ''
    if (!wanted) {
      return { ok: false, message: 'Informe o pane de destino.' }
    }
    const view = await readArcoView(caller, call)
    const match = matchPane(view, wanted, caller)
    if ('error' in match) {
      return { ok: false, message: match.error }
    }
    if ('orphanId' in match) {
      return {
        ok: false,
        message: `A sessão ${match.orphanId.slice(0, 8)} não está aberta neste perfil.`
      }
    }
    const pane = match.pane
    const ref = pane.row.ref
    if (pane.row.status === 'offline' || !pane.terminal.ptyId) {
      return {
        ok: false,
        message: `O pane ${ref} não está rodando. Abra-o no app e mande de novo.`
      }
    }
    if (pane.row.status === 'asking' || holdFor(pane.terminal.ptyId) === 'prompt') {
      return { ok: false, message: askingRefusal(ref, pane.row.asking ?? 'pergunta') }
    }
    const sender = matchPane(view, 'current', caller)
    const senderRef = 'pane' in sender ? sender.pane.row.ref : null
    const delivered = payload.raw === true ? text : withSenderLine(text, senderRef, pane.row.agent)
    try {
      const outcome = await queue.submit(targetOf(pane), delivered)
      const message =
        outcome === 'delivered'
          ? deliveredMessage(pane)
          : queuedMessage(ref, holdFor(pane.terminal.ptyId) !== null)
      return { ok: true, message, data: { sessionId: pane.row.id, ref, status: outcome } }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      return { ok: false, message: `Não consegui escrever no pane ${ref}: ${reason.slice(0, 160)}` }
    }
  }
}
