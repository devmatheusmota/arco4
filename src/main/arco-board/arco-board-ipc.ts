// The board page's channel to the board: a snapshot to read, and the same routes the CLI and the
// MCP tools call, so every edit from the page goes through the board's own checks.
import { ipcMain } from 'electron'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type {
  ArcoBoardRouteName,
  ArcoBoardRouteResult,
  ArcoBoardSnapshot
} from '../../shared/arco-board/arco-board-ipc-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import type { ArcoBoard } from './arco-board'
import { initArcoBoard } from './arco-board-instance'

const PAGE_ROUTES: readonly ArcoBoardRouteName[] = ['todo', 'todo/edit', 'todo/delete']

function isPageRoute(value: unknown): value is ArcoBoardRouteName {
  return PAGE_ROUTES.some((route) => route === value)
}

/** Runs with the core handlers at startup; it also starts the board, without waiting for it. */
export function registerArcoBoardHandlers(): void {
  let revision = 0
  const ready = (): Promise<ArcoBoard> => initArcoBoard(getAppEnvironment().getPath('userData'))
  void ready().then(
    (board) => {
      board.store.subscribe(() => {
        revision += 1
      })
    },
    (error: unknown) => console.error('[arco-board] the board did not start:', error)
  )

  ipcMain.handle('arcoBoard:getSnapshot', async (): Promise<ArcoBoardSnapshot> => {
    const board = await ready()
    return {
      revision,
      todos: [...board.store.todos],
      projects: [...board.store.projects]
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
}
