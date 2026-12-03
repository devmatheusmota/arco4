// Every pane, front and project route, as one module the listener registers.
import type { ArcoRoute } from '../server/arco-routes'
import { groupListRoute, projectListRoute, sessionListRoute } from './arco-list-routes'
import { makeSessionOpenRoute } from './arco-session-open'

export const ARCO_SESSION_ROUTES: Readonly<Record<string, ArcoRoute>> = {
  'session/list': sessionListRoute,
  'group/list': groupListRoute,
  'project/list': projectListRoute,
  session: makeSessionOpenRoute()
}
