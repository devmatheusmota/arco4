// The board page's channel to the board: a snapshot to read, and the same routes `orca todo`
// calls, so every edit from the page goes through the board's own checks.
import { BrowserWindow, clipboard, ClipboardItem, ipcMain } from 'electron'
import type { ArcoAdoPullRequestReview } from '../../shared/arco-board/ado-pull-request-review'
import {
  ARCO_BOARD_ADO_REVIEW_CHANNEL,
  ARCO_BOARD_CHANGED_CHANNEL,
  ARCO_BOARD_FRONT_AGENTS,
  type ArcoAdoTerminalReferenceTarget,
  type ArcoBoardChange,
  type ArcoBoardOpenFrontRequest,
  type ArcoBoardOpenFrontResult,
  type ArcoBoardRouteName,
  type ArcoBoardRouteResult,
  type ArcoBoardSnapshot
} from '../../shared/arco-board/arco-board-ipc-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { parseAdoWorkItemRef, readAdoWorkItem } from './ado-work-item-read'
import {
  boardAdoOrg,
  parseAdoTerminalReference,
  resolveAdoTerminalReference
} from './ado-terminal-reference'
import { parseAdoPullRequestRef } from './ado-pull-request-review-read'
import { startAdoPullRequestWatch, type AdoPullRequestWatch } from './ado-pull-request-watch'
import {
  parseApprovalDecision,
  type ArcoApprovalDecision,
  type ArcoApprovalRequest
} from '../../shared/arco-board/approval-types'
import { deliverApprovalAnswer, noticeApprovalRequest, showBoardNotice } from './approval-delivery'
import { onBoardNotice } from './board-notices'
import { concludeFront } from './front-conclude'
import { registerArcoBoardEscutaHandlers } from './arco-board-escuta-ipc'
import { registerArcoBoardSyncHandlers } from './arco-board-sync-ipc'
import { openFrontFromTask } from './arco-board-open-front'
import { readyArcoBoard, runBoardRoute } from './board-route-runner'

const PAGE_ROUTES: readonly ArcoBoardRouteName[] = ['todo', 'todo/edit', 'todo/delete']

function isPageRoute(value: unknown): value is ArcoBoardRouteName {
  return PAGE_ROUTES.some((route) => route === value)
}

// A burst of edits (an import, an agent's run of `orca todo edit`) reaches the page as one ping.
const CHANGE_PING_DELAY_MS = 50

function sendToWindows(channel: string, payload: ArcoBoardChange | ArcoAdoPullRequestReview): void {
  for (const target of BrowserWindow.getAllWindows()) {
    if (!target.isDestroyed() && !target.webContents.isDestroyed()) {
      target.webContents.send(channel, payload)
    }
  }
}

// "Copy" copies on his click, before the ask closes, so a failed copy leaves it open; the agent is
// then only told not to send. An edited text goes plain: the HTML was made for the original. An
// orphan ask copies whatever it was made with: he sends it by hand.
async function copyOnClick(
  asked: ArcoApprovalRequest | null,
  decision: ArcoApprovalDecision
): Promise<boolean> {
  const copies =
    decision.decision === 'copy'
      ? asked?.copyable
      : decision.decision === 'discard' && decision.copy
  if (!copies || asked?.status !== 'pending') {
    return true
  }
  const edited = decision.decision === 'copy' ? decision.text : undefined
  const formats: Record<string, string> = { 'text/plain': edited ?? asked.text }
  if (asked.html && !edited) {
    formats['text/html'] = asked.html
  }
  return clipboard.write([new ClipboardItem(formats)]).then(
    () => true,
    (error: unknown) => {
      console.error('[arco-board] the approval copy failed', error)
      return false
    }
  )
}

/** Runs with the core handlers at startup; it also starts the board, without waiting for it. */

export function registerArcoBoardHandlers(): void {
  registerArcoBoardEscutaHandlers()
  registerArcoBoardSyncHandlers()
  onBoardNotice(showBoardNotice)
  let revision = 0
  let pending: ReturnType<typeof setTimeout> | null = null
  let prWatch: AdoPullRequestWatch | null = null
  void readyArcoBoard().then(
    (board) => {
      prWatch = startAdoPullRequestWatch({
        board,
        onReview: (review) => sendToWindows(ARCO_BOARD_ADO_REVIEW_CHANNEL, review)
      })
      const ping = () => {
        revision += 1
        pending ??= setTimeout(() => {
          pending = null
          sendToWindows(ARCO_BOARD_CHANGED_CHANNEL, { revision })
        }, CHANGE_PING_DELAY_MS)
      }
      // Every writer (this page, `orca todo` from any pane) goes through the store.
      board.store.subscribe(ping)
      board.approvals.subscribe((request) => {
        ping()
        if (request.status === 'pending') {
          noticeApprovalRequest(request)
        }
      })
    },
    (error: unknown) => console.error('[arco-board] the board did not start:', error)
  )

  ipcMain.handle('arcoBoard:getSnapshot', async (): Promise<ArcoBoardSnapshot> => {
    const board = await readyArcoBoard()
    const stageSince: Record<string, number> = {}
    for (const todo of board.store.todos) {
      const since = todo.completed ? null : board.store.events.stageSince(todo.id)
      if (since !== null) {
        stageSince[todo.id] = since
      }
    }
    return {
      revision,
      todos: [...board.store.todos],
      projects: [...board.store.projects],
      approvals: board.approvals.pending,
      stageSince
    }
  })

  ipcMain.handle(
    'arcoBoard:runRoute',
    async (_event, route: unknown, params: unknown): Promise<ArcoBoardRouteResult> => {
      if (!isPageRoute(route)) {
        return { ok: false, message: `Rota do quadro desconhecida: ${String(route)}` }
      }
      return runBoardRoute(route, isJsonRecord(params) ? params : {}, {}, { source: 'ui' })
    }
  )

  ipcMain.handle('arcoBoard:getAdoWorkItem', async (_event, request: unknown) => {
    const ref = parseAdoWorkItemRef(request)
    return ref ? readAdoWorkItem(ref) : null
  })

  ipcMain.handle(
    'arcoBoard:resolveAdoReference',
    async (_event, request: unknown): Promise<ArcoAdoTerminalReferenceTarget> => {
      const ref = parseAdoTerminalReference(request)
      const { store } = await readyArcoBoard()
      const org = boardAdoOrg(store.meta, store.todos)
      return ref && org ? resolveAdoTerminalReference(ref, org) : { url: null, label: null }
    }
  )

  ipcMain.handle(
    'arcoBoard:answerApproval',
    async (_event, request: unknown): Promise<ArcoBoardRouteResult> => {
      const decision = parseApprovalDecision(request)
      if (!decision) {
        return { ok: false, message: 'Resposta de aprovação inválida.' }
      }
      const { approvals } = await readyArcoBoard()
      if (!(await copyOnClick(approvals.find(decision.id), decision))) {
        return { ok: false, message: 'A cópia para o clipboard falhou; o pedido segue aberto.' }
      }
      const answered = approvals.answer(decision)
      if (!answered) {
        return { ok: false, message: 'Esse pedido já foi respondido ou retirado.' }
      }
      const told = await deliverApprovalAnswer(answered).catch((error: unknown) => {
        console.error('[arco-board] the approval answer did not reach the front', error)
        return false
      })
      // A discarded ask comes from a front already gone: nobody to tell is the expected end.
      return told || decision.decision === 'discard'
        ? { ok: true }
        : {
            ok: true,
            message: 'Resposta registrada, mas a frente que pediu não tem mais o agente aberto.'
          }
    }
  )

  ipcMain.handle(
    'arcoBoard:concludeFront',
    async (_event, todoId: unknown): Promise<ArcoBoardRouteResult> => {
      const todo =
        typeof todoId === 'string' ? (await readyArcoBoard()).store.getTodo(todoId) : null
      if (!todo) {
        return { ok: false, message: 'Tarefa não encontrada.' }
      }
      return concludeFront(todo).catch((error: unknown) => ({
        ok: false as const,
        message: `A frente não foi concluída: ${String(error).slice(0, 160)}`
      }))
    }
  )

  ipcMain.handle('arcoBoard:getAdoPullRequestReview', async (_event, request: unknown) => {
    const ref = parseAdoPullRequestRef(request)
    return ref && prWatch ? prWatch.read(ref) : null
  })

  ipcMain.handle(
    'arcoBoard:openFront',
    async (_event, request: unknown): Promise<ArcoBoardOpenFrontResult> => {
      const parsed = openFrontRequest(request)
      if (!parsed) {
        return { ok: false, message: 'Pedido de frente inválido.' }
      }
      return openFrontFromTask(await readyArcoBoard(), parsed)
    }
  )
}

function openFrontRequest(value: unknown): ArcoBoardOpenFrontRequest | null {
  if (!isJsonRecord(value)) {
    return null
  }
  const { todoId, agent, worktree, prompt, projectId, home, purpose } = value
  const knownAgent = ARCO_BOARD_FRONT_AGENTS.find((entry) => entry === agent)
  if (typeof todoId !== 'string' || !knownAgent || (worktree !== 'new' && worktree !== 'none')) {
    return null
  }
  return {
    todoId,
    agent: knownAgent,
    worktree,
    prompt: typeof prompt === 'string' ? prompt : '',
    ...(typeof projectId === 'string' && projectId ? { projectId } : {}),
    ...(home === true ? { home: true } : {}),
    ...(purpose === 'chase' || purpose === 'contest' ? { purpose } : {})
  }
}
