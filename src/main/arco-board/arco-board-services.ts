// The board beside Orca's runtime: started once main has the runtime, before any terminal spawns.
// It drops an Arco 3 pane's identity this process may carry and seeds the sidebar from the board.
import { app } from 'electron'
import { markArcoBoardRunning } from './arco-board-agent-context'
import { scrubArco3PaneEnv } from './arco3-pane-env'
import { seedOrcaSidebarFromBoard } from './arco-board-sidebar-seed'
import { initArcoBoard } from './arco-board-instance'
import type { OrcaRepoRuntime } from './orca-project-bridge'
import { setBoardRepoRuntime } from './arco-board-repo-runtime'

export async function startArcoBoardServices(runtime: OrcaRepoRuntime): Promise<void> {
  scrubArco3PaneEnv(process.env)
  setBoardRepoRuntime(runtime)
  try {
    const board = await initArcoBoard(app.getPath('userData'))
    markArcoBoardRunning()
    void seedOrcaSidebarFromBoard(board, runtime).catch((error: unknown) => {
      console.warn('[arco-board] could not add the imported projects to the sidebar', error)
    })
  } catch (error) {
    console.error('[arco-board] the task board did not open', error)
  }
}
