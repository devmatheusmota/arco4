import { useEffect, useState } from 'react'
import type { ArcoAdoWorkItem } from '../../../../../shared/arco-board/arco-board-ipc-types'

// A front switch re-reads after this long, so the state follows Azure DevOps without polling.
const READ_TTL_MS = 5 * 60_000

type Read = { item: ArcoAdoWorkItem | null; at: number }

const reads = new Map<string, Read>()
const inFlight = new Map<string, Promise<ArcoAdoWorkItem | null>>()

function readWorkItem(
  key: string,
  org: string,
  project: string,
  id: number
): Promise<ArcoAdoWorkItem | null> {
  const api = window.api.arcoBoard
  let request = inFlight.get(key)
  if (!request) {
    request = (api ? api.getAdoWorkItem({ org, project, id }) : Promise.resolve(null))
      .catch(() => null)
      .then((item) => {
        reads.set(key, { item, at: Date.now() })
        inFlight.delete(key)
        return item
      })
    inFlight.set(key, request)
  }
  return request
}

/** The work item as Azure DevOps has it; null until read, and without a token. */
export function useAdoWorkItem(
  org: string | null,
  project: string | null,
  id: number | null
): ArcoAdoWorkItem | null {
  const key = org && project && id ? `${org}/${project}#${id}` : null
  const [, setReadCount] = useState(0)
  useEffect(() => {
    if (!key || !org || !project || !id) {
      return
    }
    const cached = reads.get(key)
    if (cached && Date.now() - cached.at < READ_TTL_MS) {
      return
    }
    let live = true
    void readWorkItem(key, org, project, id).then(() => {
      if (live) {
        setReadCount((count) => count + 1)
      }
    })
    return () => {
      live = false
    }
  }, [key, org, project, id])
  return key ? (reads.get(key)?.item ?? null) : null
}
