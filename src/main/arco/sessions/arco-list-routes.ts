// The read-only routes: session/list, group/list and project/list.
import type { ArcoAnswer, ArcoCaller, ArcoRoute } from '../server/arco-routes'
import { readArcoView } from './arco-orca-snapshot'
import { groupRows } from './arco-session-view'
import type { ArcoSessionRow } from './arco-session-types'

export const sessionListRoute: ArcoRoute = async (
  _payload,
  caller: ArcoCaller
): Promise<ArcoAnswer> => {
  const view = await readArcoView(caller)
  return { ok: true, data: { sessions: view.panes.map((pane) => withoutEmpty(pane.row)) } }
}

export const groupListRoute: ArcoRoute = async (_payload, caller) => {
  const view = await readArcoView(caller)
  return { ok: true, data: { groups: groupRows(view) } }
}

export const projectListRoute: ArcoRoute = async (_payload, caller) => {
  const view = await readArcoView(caller)
  return { ok: true, data: { projects: view.projects } }
}

/** Optional fields appear only when they hold something, as in Arco 3. */
function withoutEmpty(row: ArcoSessionRow): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).filter(([, value]) => value !== undefined && value !== null && value !== '')
  )
}
