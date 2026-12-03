// The read-only routes: session/list, group/list and project/list.
import type { ArcoAnswer, ArcoCaller, ArcoRoute } from '../server/arco-routes'
import { readArcoView } from './arco-orca-snapshot'
import { groupRows } from './arco-session-view'
import type { ArcoPane, ArcoSessionRow, ArcoView } from './arco-session-types'

/** What another module adds to a session row: the board's project and the task the pane holds. */
export type ArcoSessionRowExtras = (
  pane: ArcoPane,
  view: ArcoView
) => Partial<Pick<ArcoSessionRow, 'project' | 'projectId'>> & {
  todo?: string
  todoTitle?: string
}

let rowExtras: ArcoSessionRowExtras | null = null

export function setArcoSessionRowExtras(extras: ArcoSessionRowExtras | null): void {
  rowExtras = extras
}

export const sessionListRoute: ArcoRoute = async (
  _payload,
  caller: ArcoCaller
): Promise<ArcoAnswer> => {
  const view = await readArcoView(caller)
  const rows = view.panes.map((pane) =>
    withoutEmpty({ ...pane.row, ...(rowExtras ? rowExtras(pane, view) : {}) })
  )
  return { ok: true, data: { sessions: rows } }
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
function withoutEmpty(
  row: ArcoSessionRow & { todo?: string; todoTitle?: string }
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).filter(([, value]) => value !== undefined && value !== null && value !== '')
  )
}
