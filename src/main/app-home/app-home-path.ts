import { homedir } from 'node:os'
import { join } from 'node:path'
import { APP_HOME_DIRECTORY_NAME } from '../../shared/app-lifecycle/identity/app-home-directory'

/** A path inside the app's own folder in the user's home (`~/.arco4`). */
export function appHomePath(...segments: string[]): string {
  return join(homedir(), APP_HOME_DIRECTORY_NAME, ...segments)
}
