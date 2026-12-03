// The board page's channel to the board: a snapshot to read, and the same routes the CLI and the
// MCP tools call, so every edit from the page goes through the board's own checks.
import { BrowserWindow, ipcMain } from 'electron'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import {
  ARCO_BOARD_CHANGED_CHANNEL,
  ARCO_BOARD_FRONT_AGENTS,
  type ArcoBoardChange,
  type ArcoBoardLivePane,
  type ArcoBoardOpenFrontRequest,
  type ArcoBoardOpenFrontResult,
  type ArcoBoardRouteName,
  type ArcoBoardRouteResult,
  type ArcoBoardSnapshot
} from '../../shared/arco-board/arco-board-ipc-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { readArcoView } from '../arco/sessions/arco-orca-snapshot'
import type { ArcoBoard } from './arco-board'
import { initArcoBoard } from './arco-board-instance'
import { openFrontFromTask } from './arco-board-open-front'

const PAGE_ROUTES: readonly ArcoBoardRouteName[] = ['todo', 'todo/edit', 'todo/delete']

function isPageRoute(value: unknown): value is ArcoBoardRouteName {
  return PAGE_ROUTES.some((route) => route === value)
}

// A burst of edits (an import, an agent's run of todo_edit calls) reaches the page as one ping.
const CHANGE_PING_DELAY_MS = 50

function pingWindows(change: ArcoBoardChange): void {
  for (const target of BrowserWindow.getAllWindows()) {
    if (!target.isDestroyed() && !target.webContents.isDestroyed()) {
      target.webContents.send(ARCO_BOARD_CHANGED_CHANNEL, change)
    }
  }
}

/** Runs with the core handlers at startup; it also starts the board, without waiting for it. */
export function registerArcoBoardHandlers(): void {
  let revision = 0
  let pending: ReturnType<typeof setTimeout> | null = null
  const ready = (): Promise<ArcoBoard> => initArcoBoard(getAppEnvironment().getPath('userData'))
  void ready().then(
    (board) => {
      // Every writer (this page, the CLI, the MCP tools of other panes) goes through the store.
      board.store.subscribe(() => {
        revision += 1
        pending ??= setTimeout(() => {
          pending = null
          pingWindows({ revision })
        }, CHANGE_PING_DELAY_MS)
      })
    },
    (error: unknown) => console.error('[arco-board] the board did not start:', error)
  )

  ipcMain.handle('arcoBoard:getSnapshot', async (): Promise<ArcoBoardSnapshot> => {
    const board = await ready()
    return {
      revision,
      todos: [...board.store.todos],
      projects: [...board.store.projects],
      livePanes: await livePanes()
    }
  })

  ipcMain.handle(
    'arcoBoard:runRoute',
    async (_event, route: unknown, params: unknown): Promise<ArcoBoardRouteResult> => {
      if (!isPageRoute(route)) {
        return { ok: false, message: `Rota do quadro desconhecida: ${String(route)}` }
      }
      const board = await ready()
      return board.routes[route](isJsonRecord(params) ? params : {}, {
        callerSessionId: null,
        source: 'ui'
      })
    }
  )

  ipcMain.handle(
    'arcoBoard:openFront',
    async (_event, request: unknown): Promise<ArcoBoardOpenFrontResult> => {
      const parsed = openFrontRequest(request)
      if (!parsed) {
        return { ok: false, message: 'Pedido de frente inválido.' }
      }
      return openFrontFromTask(await ready(), parsed)
    }
  )
}

// Background panes (a front opened from the page, an agent's session_open) have no tab in the
// window until it shows their workspace, so "open" comes from the listener's view.
async function livePanes(): Promise<Record<string, ArcoBoardLivePane>> {
  const view = await readArcoView({ sessionId: null, cwd: null }).catch(() => null)
  const panes: Record<string, ArcoBoardLivePane> = {}
  for (const pane of view?.panes ?? []) {
    const { worktreeId, tabId, leafId } = pane.terminal
    panes[pane.row.id] = { worktreeId, tabId, leafId }
  }
  return panes
}

function openFrontRequest(value: unknown): ArcoBoardOpenFrontRequest | null {
  if (!isJsonRecord(value)) {
    return null
  }
  const { todoId, agent, worktree, prompt, projectId } = value
  const knownAgent = ARCO_BOARD_FRONT_AGENTS.find((entry) => entry === agent)
  if (typeof todoId !== 'string' || !knownAgent || (worktree !== 'new' && worktree !== 'none')) {
    return null
  }
  return {
    todoId,
    agent: knownAgent,
    worktree,
    prompt: typeof prompt === 'string' ? prompt : '',
    ...(typeof projectId === 'string' && projectId ? { projectId } : {})
  }
}
