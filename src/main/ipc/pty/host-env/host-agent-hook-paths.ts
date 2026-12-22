import { getSharedManagedHookRoot } from '../../../agent-hooks/installation/scripts/managed-hook-script-path'
import { applyClaudeHookPluginEnv } from './claude-agent-view'
import { AGENT_HOOK_ROOT_ENV } from './spawn-env-keys'
import type { BuildPtyHostEnvOptions } from './types'

/** Host folders the pane's hooks resolve; a WSL guest cannot read them, so it keeps the defaults. */
export function applyHostAgentHookPaths(
  baseEnv: Record<string, string>,
  opts: BuildPtyHostEnvOptions
): void {
  if (opts.isWsl !== true) {
    // Codex's frozen command then runs the app's script instead of `~/.orca`'s, which Orca and Arco 3 own.
    baseEnv[AGENT_HOOK_ROOT_ENV] = getSharedManagedHookRoot()
  }
  applyClaudeHookPluginEnv(baseEnv, opts)
}
