import type {
  ArcoBoardChange,
  ArcoBoardOpenFrontRequest,
  ArcoBoardOpenFrontResult,
  ArcoBoardRouteName,
  ArcoBoardRouteResult,
  ArcoBoardSnapshot
} from '../../../shared/arco-board/arco-board-ipc-types'

/** Arco 4 task board; edits go through the board's routes in main, as the CLI's do. */
export type ArcoBoardApi = {
  getSnapshot: () => Promise<ArcoBoardSnapshot>
  runRoute: (
    route: ArcoBoardRouteName,
    params: Record<string, unknown>
  ) => Promise<ArcoBoardRouteResult>
  openFront: (request: ArcoBoardOpenFrontRequest) => Promise<ArcoBoardOpenFrontResult>
  onChanged: (callback: (change: ArcoBoardChange) => void) => () => void
}
