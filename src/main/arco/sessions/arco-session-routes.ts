// Every pane, front and project route, as one module the listener registers.
import type { ArcoRoute } from '../server/arco-routes'
import { groupListRoute, projectListRoute, sessionListRoute } from './arco-list-routes'
import { makeSessionOpenRoute } from './arco-session-open'
import {
  makeGroupCloseRoute,
  makeSessionCloseRoute,
  makeSessionRenameRoute
} from './arco-close-routes'
import { makeArcoSendQueue, makeSessionSendRoute } from './arco-session-send'
import type { ComposerHold } from './arco-send-queue'

export type ArcoSessionRouteDeps = {
  /** The pane composer's hold, read in process from the runtime's own screen model. */
  composerHold: (ptyId: string) => ComposerHold
}

export function arcoSessionRoutes(deps: ArcoSessionRouteDeps): Record<string, ArcoRoute> {
  const queue = makeArcoSendQueue(deps.composerHold)
  return {
    'session/list': sessionListRoute,
    'group/list': groupListRoute,
    'project/list': projectListRoute,
    session: makeSessionOpenRoute(),
    'session/send': makeSessionSendRoute(queue, deps.composerHold),
    'session/close': makeSessionCloseRoute(),
    'session/rename': makeSessionRenameRoute(),
    'group/close': makeGroupCloseRoute()
  }
}
