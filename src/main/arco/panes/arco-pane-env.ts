// Arco's variables in a pane's spawn env: its identity (ARCO_SESSION_ID, ARCO_PANE_ID), where the
// listener's endpoint is (ARCO_ENDPOINT_FILE) and Arco 4's `arco` first on PATH (ARCO_CLI_BIN_DIR,
// which the shell wrappers put back first after a login profile rebuilds PATH).
import { delimiter } from 'node:path'
import { readInheritedPath } from '../../ipc/pty/host-env/path'
import { resolvePathEnvKey } from '../../pty/environment/windows-path-segment-merge'
import { arcoCliBinDir, arcoDir, arcoEndpointFile, arcoProjectsJson } from '../arco-state'
import { arcoPaneRefFor } from './arco-pane-registry'

/** Every ARCO_* variable a pane may carry; an inherited one names another app's pane. */
export const ARCO_PANE_ENV_KEYS = [
  'ARCO_SESSION_ID',
  'ARCO_PANE_ID',
  'ARCO_PTY_ID',
  'ARCO_ENDPOINT_FILE',
  'ARCO_CLI_BIN_DIR',
  'ARCO_MCP_TOKEN',
  'ARCO_HOOKS_SETTINGS_FILE',
  'ARCO_PROJECTS_JSON'
] as const

export function stampArcoPaneEnv(env: Record<string, string>, paneKey: string | null): void {
  if (!arcoDir()) {
    return
  }
  for (const key of ARCO_PANE_ENV_KEYS) {
    delete env[key]
  }
  if (paneKey) {
    env.ARCO_SESSION_ID = paneKey
    env.ARCO_PANE_ID = arcoPaneRefFor(paneKey)
  }
  // Arco 3 never reads it from a pane it did not start, so the terminal handle is safe to expose.
  if (env.ORCA_TERMINAL_HANDLE) {
    env.ARCO_PTY_ID = env.ORCA_TERMINAL_HANDLE
  }
  const endpointFile = arcoEndpointFile()
  if (endpointFile) {
    env.ARCO_ENDPOINT_FILE = endpointFile
  }
  const projectsJson = arcoProjectsJson()
  if (projectsJson) {
    env.ARCO_PROJECTS_JSON = projectsJson
  }
  const binDir = arcoCliBinDir()
  if (binDir && process.platform !== 'win32') {
    env.ARCO_CLI_BIN_DIR = binDir
    const pathKey = resolvePathEnvKey(env, process.platform)
    const rest = readInheritedPath(env)
      .split(delimiter)
      .filter((entry) => entry.length > 0 && entry !== binDir)
    env[pathKey] = [binDir, ...rest].join(delimiter)
  }
}
