// Arco 4 task board, persisted under <userData>/arco-board/.
//   startArcoBoard({ userDataDir }) -> ArcoBoard.
//   board.routes['todo' | 'todo/list' | 'todo/show' | 'todo/edit' | 'todo/delete' | 'todo/current' |
//     'todo/link' | 'project/list' | 'project/add'](params, { callerSessionId, callerPaneKey })
//     -> { ok, message?, data? }, the Arco 3 /cli/<route> contract. board-route-runner.ts runs
//     them for Orca's `board.route` RPC (`orca todo`) and for the board page.
//   runTodoCli (src/shared/arco-board/todo-cli-run.ts): `orca todo ...` argv -> post(route) -> stdout.
//   board.setSessionDirectory(fronts): resolves `--session current`, a front by name, live holders.
//   board.ensureOrcaProject(ref, runtime): registers the project's directory as an Orca repo once.
//   await board.close() on quit: journal and history writes are async and land there.
import { join } from 'node:path'
import { ApprovalQueue } from './approval-queue'
import { AdoPrPaneWatches } from './ado-pr-pane-watches'
import { importArco3Profile, type Arco3ImportOptions } from './arco3-profile-import'
import type { Arco3ImportRecord } from './board-snapshot-codec'
import { createBoardRoutes, type BoardRoute, type BoardRouteName } from './board-routes'
import { detachedSessionDirectory, type BoardSessionDirectory } from './board-session-directory'
import { BoardStore } from './board-store'
import type { BoardRouteDeps } from './todo-add-route'
import {
  ensureOrcaProject,
  type EnsuredOrcaProject,
  type OrcaRepoRuntime
} from './orca-project-bridge'

export const ARCO_BOARD_DIR = 'arco-board'

export type ArcoBoardOptions = {
  userDataDir: string
  /** Import the Arco 3 default profile when this board never imported (default true). */
  importArco3OnFirstRun?: boolean
  arco3ProfileFile?: string
}

export type ArcoBoard = {
  store: BoardStore
  approvals: ApprovalQueue
  prWatches: AdoPrPaneWatches
  routes: Record<BoardRouteName, BoardRoute>
  dir: string
  setSessionDirectory(directory: BoardSessionDirectory): void
  importArco3Profile(options?: Arco3ImportOptions): Promise<Arco3ImportRecord>
  /** Registers the board project's directory as an Orca repo once (runtime = OrcaRuntimeService). */
  ensureOrcaProject(ref: string, runtime: OrcaRepoRuntime): Promise<EnsuredOrcaProject>
  close(): Promise<void>
}

export async function startArcoBoard(options: ArcoBoardOptions): Promise<ArcoBoard> {
  const dir = join(options.userDataDir, ARCO_BOARD_DIR)
  const store = await BoardStore.open(dir)
  const approvals = await ApprovalQueue.open(dir)
  const prWatches = await AdoPrPaneWatches.open(dir)
  const deps: BoardRouteDeps = {
    store,
    sessions: detachedSessionDirectory,
    approvals,
    prWatches
  }
  const runImport = (importOptions: Arco3ImportOptions = {}) =>
    importArco3Profile(store, { sourceFile: options.arco3ProfileFile, ...importOptions })
  if (options.importArco3OnFirstRun !== false && !store.meta.lastArco3Import) {
    try {
      await runImport()
    } catch (error) {
      console.error('[arco-board] Arco 3 import failed:', error)
    }
  }
  return {
    store,
    approvals,
    prWatches,
    routes: createBoardRoutes(deps),
    dir,
    setSessionDirectory: (directory) => {
      deps.sessions = directory
    },
    importArco3Profile: runImport,
    ensureOrcaProject: (ref, runtime) => ensureOrcaProject(store, ref, runtime),
    close: async () => {
      await approvals.flush()
      await prWatches.flush()
      await store.close()
    }
  }
}
