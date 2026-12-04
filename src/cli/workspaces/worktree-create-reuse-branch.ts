import { RuntimeClientError } from '../runtime/connection/types'

/** --reuse-branch opens the existing --branch instead of a new one (the app's Reuse branch). */
export function readReuseBranchIntent(
  flags: Map<string, string | boolean>,
  branchNameOverride: string | undefined
): { branchIntent: 'open-existing-v2' } | Record<string, never> {
  if (flags.get('reuse-branch') !== true) {
    return {}
  }
  if (!branchNameOverride) {
    throw new RuntimeClientError('invalid_argument', '--reuse-branch requires --branch <name>')
  }
  return { branchIntent: 'open-existing-v2' }
}
