// The board acts on fronts through Orca's own runtime RPC, as the `orca` CLI does, so a launch or a
// metadata write gets every check and side effect the app gives it, with no second copy here.
import { readMetadata } from '../../cli/runtime/profile/metadata'
import { sendRequest } from '../../cli/runtime/connection/transport'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'

export class OrcaRuntimeCallError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

export type OrcaRuntimeCall = <T>(
  method: string,
  params?: unknown,
  timeoutMs?: number
) => Promise<T>

export const orcaRuntimeCall: OrcaRuntimeCall = async <T>(
  method: string,
  params?: unknown,
  timeoutMs = 60_000
): Promise<T> => {
  const metadata = readMetadata(getCanonicalUserDataPath())
  const response = await sendRequest<T>(metadata, method, params, timeoutMs)
  if (response.ok) {
    return response.result
  }
  throw new OrcaRuntimeCallError(response.error.code, response.error.message)
}
