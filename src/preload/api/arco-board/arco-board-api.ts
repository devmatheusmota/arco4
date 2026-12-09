import type {
  ArcoAdoPullRequestRef,
  ArcoAdoPullRequestReview
} from '../../../shared/arco-board/ado-pull-request-review'
import type { ArcoApprovalDecision } from '../../../shared/arco-board/approval-types'
import type {
  EscutaInbox,
  EscutaItemAction,
  EscutaItemActionResult
} from '../../../shared/arco-board/escuta-items'
import type {
  ArcoAdoTerminalReference,
  ArcoAdoTerminalReferenceTarget,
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
  /** A terminal's `#id`/`!id` in the board's org: its page and title, read once per session. */
  resolveAdoReference: (ref: ArcoAdoTerminalReference) => Promise<ArcoAdoTerminalReferenceTarget>
  /** Reviewers, votes and open threads; null without a token, or when the read fails. */
  getAdoPullRequestReview: (ref: ArcoAdoPullRequestRef) => Promise<ArcoAdoPullRequestReview | null>
  onAdoPullRequestReview: (callback: (review: ArcoAdoPullRequestReview) => void) => () => void
  /** His answer to an ok request; it goes back to the pane that asked. */
  answerApproval: (decision: ArcoApprovalDecision) => Promise<ArcoBoardRouteResult>
  /** Clean and pushed: asks the front's agent for the handoff that closes it. */
  concludeFront: (todoId: string) => Promise<ArcoBoardRouteResult>
  /** The escuta's open items; `available: false` where it is not installed. */
  getEscutaInbox: () => Promise<EscutaInbox>
  actOnEscutaItem: (itemId: string, action: EscutaItemAction) => Promise<EscutaItemActionResult>
  onChanged: (callback: (change: ArcoBoardChange) => void) => () => void
}
