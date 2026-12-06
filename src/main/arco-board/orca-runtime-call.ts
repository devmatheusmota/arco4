// The board acts on fronts through Orca's own runtime RPC, as the `orca` CLI does, so a launch or a
// metadata write gets every check and side effect the app gives it, with no second copy here.
import { randomUUID } from 'node:crypto'
import { readMetadata } from '../../cli/runtime/profile/metadata'
import { sendRequest } from '../../cli/runtime/connection/transport'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../shared/orchestration/orchestration-runtime-capabilities'
import type { RuntimeOrchestrationEnvelope } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'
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

// The runtime refuses an orchestration mutation without the contract (orchestration_migration_required).
function orchestrationEnvelope(method: string): RuntimeOrchestrationEnvelope | undefined {
  return method.startsWith('orchestration.')
    ? {
        orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
        orchestrationRequestId: randomUUID()
      }
    : undefined
}

export const orcaRuntimeCall: OrcaRuntimeCall = async <T>(
  method: string,
  params?: unknown,
  timeoutMs = 60_000
): Promise<T> => {
  const metadata = readMetadata(getCanonicalUserDataPath())
  const response = await sendRequest<T>(
    metadata,
    method,
    params,
    timeoutMs,
    orchestrationEnvelope(method)
  )
  if (response.ok) {
    return response.result
  }
  throw new OrcaRuntimeCallError(response.error.code, response.error.message)
}
