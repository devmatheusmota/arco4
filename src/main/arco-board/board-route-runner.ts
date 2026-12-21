// One board route against the fronts as they are now: reads Orca's worktrees so the route can
// answer `current` and live holders, runs it, then mirrors the task's Azure DevOps PR onto its
// front, so the sidebar card shows the PR of the task the front works on, and takes it off the
// front the task left.
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { sameFront, type FrontTie } from '../../shared/arco-board/front-identity'
import type { AdoPullRequest, TodoItem, TodoEventSource } from '../../shared/arco-board/task-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { findTodoByRef } from '../../shared/arco-board/todo-ref-match'
import type { WorkspaceAttachment } from '../../shared/worktree/types'
import { getAzureDevOpsRepoRef } from '../azure-devops/repository-ref'
import { verifiedAdoRefInput } from './ado-ref-verified-input'
import type { ArcoBoard } from './arco-board'
import { initArcoBoard } from './arco-board-instance'
import {
  makeFrontDirectory,
  readBoardFronts,
  readFrontTerminals,
  sessionRefNeedsTerminals,
  type BoardFront
} from './board-fronts'
import type { BoardRouteName } from './board-routes'
import { detachedSessionDirectory } from './board-session-directory'
import { concludeFront } from './front-conclude'
import { orcaRuntimeCall, type OrcaRuntimeCall } from './orca-runtime-call'
import type { BoardRouteResult } from './todo-request-checks'

export type BoardCaller = { worktreeId?: string | null; paneKey?: string | null }

/** Routes whose answer can carry a task newly tied to a front or with a new PR. */
const MIRRORED_ROUTES: ReadonlySet<BoardRouteName> = new Set(['todo', 'todo/edit', 'todo/link'])

export function readyArcoBoard(): Promise<ArcoBoard> {
  return initArcoBoard(getAppEnvironment().getPath('userData'))
}

export async function runBoardRoute(
  name: BoardRouteName,
  request: Record<string, unknown>,
  caller: BoardCaller,
  options: { source?: TodoEventSource; call?: OrcaRuntimeCall } = {}
): Promise<BoardRouteResult> {
  const call = options.call ?? orcaRuntimeCall
  const board = await readyArcoBoard()
  const params =
    typeof request.adoRefInput === 'string' && request.adoRefInput
      ? {
          ...request,
          adoRefInput: await verifiedAdoRefInput(
            request.adoRefInput,
            board.store.meta.adoDefaults ?? {}
          )
        }
      : request
  const fronts = await readBoardFronts(call).catch((error: unknown) => {
    console.warn('[arco-board] could not read the fronts; routes see none', error)
    return null
  })
  const target =
    typeof params.ref === 'string' ? findTodoByRef(board.store.todos, params.ref).todo : undefined
  // A tab holder is open only while its tab is, which only the terminals tell.
  const terminals =
    fronts && (sessionRefNeedsTerminals(fronts, params.session) || target?.session?.tabId)
      ? await readFrontTerminals(call).catch(() => [])
      : []
  board.setSessionDirectory(
    fronts
      ? makeFrontDirectory(() => board.store.projects, fronts, terminals)
      : detachedSessionDirectory
  )
  const previousFront = fronts && MIRRORED_ROUTES.has(name) ? (target?.session ?? null) : null
  const wasDone = target?.status === 'done'
  const answer = board.routes[name](params, {
    callerSessionId: caller.worktreeId?.trim() || null,
    callerPaneKey: caller.paneKey?.trim() || null,
    ...(options.source ? { source: options.source } : {})
  })
  if (answer.ok && fronts && MIRRORED_ROUTES.has(name)) {
    const answered = isJsonRecord(answer.data) ? answer.data.todo : null
    const todo = isJsonRecord(answered) ? board.store.getTodo(String(answered.id)) : undefined
    if (todo) {
      await releaseTaskPullRequests(todo, previousFront, board.store.todos, fronts, call).catch(
        (error: unknown) => {
          console.warn('[arco-board] could not unlink the task PR from its old front', error)
        }
      )
      await mirrorTaskPullRequest(todo, fronts, call).catch((error: unknown) => {
        console.warn('[arco-board] could not link the task PR to its front', error)
      })
    }
  }
  if (answer.ok && name === 'todo/edit' && !wasDone) {
    concludeOnDone(answer.data, board, caller, call)
  }
  return answer
}

/** A task moved to done from outside its own front: that front is concluded. Its own agent setting
 *  done is already wrapping up (the handoff skill), so it is left to finish. */
function concludeOnDone(
  data: unknown,
  board: ArcoBoard,
  caller: BoardCaller,
  call: OrcaRuntimeCall
): void {
  const answered = isJsonRecord(data) ? data.todo : null
  const todo = isJsonRecord(answered) ? board.store.getTodo(String(answered.id)) : null
  const owner = todo?.session
  if (!todo || todo.status !== 'done' || !owner?.id) {
    return
  }
  const fromOwnFront =
    caller.worktreeId?.trim() === owner.id &&
    (!owner.tabId || Boolean(caller.paneKey?.startsWith(`${owner.tabId}:`)))
  if (fromOwnFront) {
    return
  }
  void concludeFront(todo, call).then(
    (result) => console.info(`[arco-board] concluding the front of ${todo.id}: ${result.message}`),
    (error: unknown) =>
      console.error(`[arco-board] the front of ${todo.id} was not concluded`, error)
  )
}

function sameRepository(a: string, b: string): boolean {
  const key = (value: string): string => decodeURIComponent(value).trim().toLowerCase()
  return key(a) === key(b)
}

/** The task's PR in the front's own repository, else the newest one it lists. */
async function pullRequestForFront(
  prs: readonly AdoPullRequest[],
  front: BoardFront
): Promise<AdoPullRequest> {
  if (prs.length > 1) {
    const repo = await getAzureDevOpsRepoRef(front.path).catch(() => null)
    const own = repo
      ? prs.find((pr) => pr.repository && sameRepository(pr.repository, repo.repository))
      : undefined
    if (own) {
      return own
    }
  }
  return prs.at(-1)!
}

/**
 * Takes the task's PRs off the front it left, unless another task on that front lists them. A tab
 * front never got them: its card is the project folder's.
 */
export async function releaseTaskPullRequests(
  todo: TodoItem,
  previousFront: FrontTie | null,
  todos: readonly TodoItem[],
  fronts: readonly BoardFront[],
  call: OrcaRuntimeCall
): Promise<void> {
  if (!previousFront || previousFront.tabId || sameFront(todo.session, previousFront)) {
    return
  }
  const front = fronts.find((item) => item.id === previousFront.id && !item.isArchived)
  const stillHeld = new Set(
    todos
      .filter((other) => other.id !== todo.id && sameFront(other.session, previousFront))
      .flatMap((other) => other.adoRef?.prs?.map((pr) => pr.id) ?? [])
  )
  const released = new Set(
    (todo.adoRef?.prs ?? []).map((pr) => pr.id).filter((id) => !stillHeld.has(id))
  )
  if (!front || released.size === 0) {
    return
  }
  const slot = front.linkedAzureDevOpsPR
  // The slot alone is a link saved before linkedItems existed.
  const items: WorkspaceAttachment[] = front.linkedItems?.length
    ? front.linkedItems
    : slot != null
      ? [{ provider: 'azure-devops', type: 'pr', number: slot }]
      : []
  const kept = items.filter(
    (item) => !(item.provider === 'azure-devops' && item.type === 'pr' && released.has(item.number))
  )
  if (kept.length === items.length) {
    return
  }
  await call('worktree.set', {
    worktree: `id:${front.id}`,
    linkedItemsBase: items,
    linkedItems: kept,
    linkedItemsSelectionChanged: false
  })
}

/**
 * Fills the front's `linkedAzureDevOpsPR` unless it already names one of the task's PRs. A project
 * folder's card is no front's, so a task tied there leaves it alone.
 */
export async function mirrorTaskPullRequest(
  todo: TodoItem,
  fronts: readonly BoardFront[],
  call: OrcaRuntimeCall
): Promise<void> {
  const front = todo.session
    ? fronts.find(
        (item) => item.id === todo.session!.id && !item.isArchived && !item.isMainWorktree
      )
    : undefined
  const prs = todo.adoRef?.prs ?? []
  if (!front || prs.length === 0) {
    return
  }
  const linked = front.linkedAzureDevOpsPR ?? null
  if (linked !== null && prs.some((pr) => pr.id === linked)) {
    return
  }
  const pr = await pullRequestForFront(prs, front)
  await call('worktree.set', { worktree: `id:${front.id}`, linkedAzureDevOpsPR: pr.id })
}
