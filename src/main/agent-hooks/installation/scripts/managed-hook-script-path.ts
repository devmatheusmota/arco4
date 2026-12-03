import { homedir } from 'node:os'
import { join } from 'node:path'
import { APP_HOME_DIRECTORY_NAME } from '../../../../shared/app-lifecycle/identity/app-home-directory'

// Parallel instances of this app must share one user-wide script path.
export function getSharedManagedScriptPath(scriptFileName: string): string {
  return join(homedir(), APP_HOME_DIRECTORY_NAME, 'agent-hooks', scriptFileName)
}
