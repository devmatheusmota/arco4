// What the board page and the main process exchange; the board's rules stay in main.
import type { ArcoApprovalRequest } from './approval-types'
import type { BoardProject, TodoItem } from './task-types'

export const ARCO_BOARD_CHANGED_CHANNEL = 'arcoBoard:changed'
/** Every Azure DevOps PR review main reads, so an open sidebar follows the watch. */
export const ARCO_BOARD_ADO_REVIEW_CHANNEL = 'arcoBoard:adoPullRequestReview'

export type ArcoBoardSnapshot = {
  /** Grows with every change in main, so a page can drop a reply older than what it shows. */
  revision: number
  todos: TodoItem[]
  projects: BoardProject[]
  /** Ok requests the fronts' agents wait on. */
  approvals: ArcoApprovalRequest[]
  /** Open task id -> when it entered its current stage (todo-events.jsonl); absent means createdAt. */
  stageSince?: Record<string, number>
}

export type ArcoBoardChange = { revision: number }

/** The Arco 3 `/cli/<route>` routes the page uses; main refuses any other name. */
export type ArcoBoardRouteName = 'todo' | 'todo/edit' | 'todo/delete'

export type ArcoBoardRouteResult =
  | { ok: true; message?: string; data?: unknown }
  | { ok: false; message: string }

export type ArcoBoardFrontAgent = 'claude' | 'codex' | 'opencode'
export const ARCO_BOARD_FRONT_AGENTS: readonly ArcoBoardFrontAgent[] = [
  'claude',
  'codex',
  'opencode'
]

export type ArcoBoardOpenFrontRequest = {
  todoId: string
  agent: ArcoBoardFrontAgent
  /** `new`: a workspace of its own; `none`: a tab in the project's own folder. */
  worktree: 'new' | 'none'
  prompt: string
  /** Board project for a task filed without one; the task stays without it afterwards. */
  projectId?: string
  /** Opens in his home folder (a tab there, no worktree) instead of a project. */
  home?: boolean
  /**
   * `chase`: a session to write the chase message; `contest`: one that checks whether the task is
   * right. In both the task keeps its front and its stage.
   */
  purpose?: 'work' | 'chase' | 'contest'
  /** `orca front child`: the new worktree is recorded as a child of this one. */
  parentWorktreeId?: string
}

/** A task's Azure DevOps work item, as the board stores it (`adoRef`). */
export type ArcoAdoWorkItemRef = { org: string; project: string; id: number }

/** What Azure DevOps answers for a work item, read with the token Orca uses for PRs. */
export type ArcoAdoWorkItem = { id: number; type: string; title: string; state: string }

/** `#25464` (work item) or `!12639` (pull request) printed in a terminal. */
export type ArcoAdoTerminalReference = { kind: 'workItem' | 'pullRequest'; id: number }

export type ArcoAdoTerminalReferenceTarget = {
  /** Null: nothing to open (not found, a PR that could not be read, no org on the board). */
  url: string | null
  /** Type and title, for the link tooltip; null when unread. */
  label: string | null
}

export type ArcoBoardOpenFrontResult =
  | { ok: true; paneKey: string; worktreeId: string; todo: TodoItem | null }
  | { ok: false; message: string }
