// Orca's repo registry as the board services received it; apart from them, so the runtime's
// `orca front child` reaches it without loading Electron.
import type { OrcaRepoRuntime } from './orca-project-bridge'

let repos: OrcaRepoRuntime | null = null

/** Orca's repo registry, for a front opened on a board project Orca does not know yet. */
export function boardRepoRuntime(): OrcaRepoRuntime | null {
  return repos
}

export function setBoardRepoRuntime(runtime: OrcaRepoRuntime): void {
  repos = runtime
}
