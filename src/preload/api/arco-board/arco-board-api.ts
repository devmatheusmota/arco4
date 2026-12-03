import type {
  ArcoAdoWorkItem,
  ArcoAdoWorkItemRef,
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
  /** Null without an Azure DevOps token, or when the read fails. */
  getAdoWorkItem: (ref: ArcoAdoWorkItemRef) => Promise<ArcoAdoWorkItem | null>
  onChanged: (callback: (change: ArcoBoardChange) => void) => () => void
}
