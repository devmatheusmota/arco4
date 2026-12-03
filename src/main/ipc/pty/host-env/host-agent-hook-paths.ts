import { CLAUDE_HOOK_PLUGIN_DIR_ENV } from '../../../../shared/agent-hook-listener/providers/claude/claude-hook-plugin'
import { isTuiAgentEnabled } from '../../../../shared/agent-launch/catalog/tui-agent-selection'
import { getSharedManagedHookRoot } from '../../../agent-hooks/installation/scripts/managed-hook-script-path'
import { getClaudeHookPluginDir } from '../../../claude/hooks/claude-hook-plugin'
import { AGENT_HOOK_ROOT_ENV } from './spawn-env-keys'
import type { BuildPtyHostEnvOptions } from './types'

/** Host folders the pane's hooks resolve; a WSL guest cannot read them, so it keeps the defaults. */
export function applyHostAgentHookPaths(
  baseEnv: Record<string, string>,
  opts: Pick<BuildPtyHostEnvOptions, 'isWsl' | 'disabledTuiAgents' | 'userDataPath'>
): void {
  if (opts.isWsl === true) {
    return
  }
  // Codex's frozen command then runs the app's script instead of `~/.orca`'s, which Orca and Arco 3 own.
  baseEnv[AGENT_HOOK_ROOT_ENV] = getSharedManagedHookRoot()
  if (isTuiAgentEnabled('claude', opts.disabledTuiAgents)) {
    baseEnv[CLAUDE_HOOK_PLUGIN_DIR_ENV] = getClaudeHookPluginDir(opts.userDataPath)
  }
}
