import { appHomePath } from '../../../app-home/app-home-path'

/** Folder holding `agent-hooks/`; panes export it as ORCA_AGENT_HOOK_ROOT for commands frozen on `.orca`. */
export function getSharedManagedHookRoot(): string {
  return appHomePath()
}

// Parallel instances of this app must share one user-wide script path.
export function getSharedManagedScriptPath(scriptFileName: string): string {
  return appHomePath('agent-hooks', scriptFileName)
}
