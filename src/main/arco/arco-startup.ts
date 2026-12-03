// Brings Arco 4's `arco` up in main: its state under userData, the routes and tools, the listener,
// and the CLI launcher panes get first on PATH. Runs before any terminal spawns.
import { app } from 'electron'
import { join } from 'node:path'
import { initArcoBoard } from '../arco-board/arco-board-instance'
import type { OrcaRepoRuntime } from '../arco-board/orca-project-bridge'
import { attachArcoBoard } from './board/arco-board-attach'
import { arcoCliBinDir, arcoCliVersion, arcoEndpointFile, configureArcoState } from './arco-state'
import { ARCO_PANE_ENV_KEYS } from './panes/arco-pane-env'
import { loadArcoPaneRegistry } from './panes/arco-pane-registry'
import { registerArcoTools } from './mcp/arco-mcp-tool'
import { registerArcoRoutes } from './server/arco-routes'
import { startArcoListener } from './server/arco-listener'
import { ARCO_SESSION_TOOLS } from './sessions/arco-session-tools'
import { arcoSessionRoutes, type ArcoSessionRouteDeps } from './sessions/arco-session-routes'
import {
  arcoCliEntryPath,
  arcoCliLauncherScript,
  writeArcoCliLauncher
} from './cli/arco-cli-launcher'

export type ArcoStartDeps = ArcoSessionRouteDeps & {
  /** Orca's repo registry, for session_open on a board project Orca does not know yet. */
  orcaRepos: OrcaRepoRuntime
}

export async function startArco(deps: ArcoStartDeps): Promise<void> {
  // Launched from an Arco 3 pane, this process carries that pane's identity; no child may inherit it.
  for (const key of ARCO_PANE_ENV_KEYS) {
    delete process.env[key]
  }
  const version = arcoCliVersion(app.getVersion())
  const userData = app.getPath('userData')
  configureArcoState({ dir: join(userData, 'arco'), version })
  await loadArcoPaneRegistry()
  registerArcoRoutes(arcoSessionRoutes(deps))
  registerArcoTools(ARCO_SESSION_TOOLS)
  try {
    attachArcoBoard(await initArcoBoard(userData), deps.orcaRepos)
  } catch (error) {
    console.error('[arco] the task board did not open; todo routes and tools stay off', error)
  }
  try {
    await startArcoListener()
  } catch (error) {
    console.error('[arco] the arco listener did not start; panes get no arco MCP server', error)
  }
  const binDir = arcoCliBinDir()
  const endpointFile = arcoEndpointFile()
  if (binDir && endpointFile) {
    await writeArcoCliLauncher(
      binDir,
      arcoCliLauncherScript({
        executable: process.execPath,
        entry: await arcoCliEntryPath(join(app.getAppPath(), 'out', 'main')),
        endpointFile,
        version
      })
    )
  }
}
