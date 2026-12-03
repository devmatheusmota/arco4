// What the board page and the main process exchange; the board's rules stay in main.
import type { BoardProject, TodoItem } from './task-types'

export const ARCO_BOARD_CHANGED_CHANNEL = 'arcoBoard:changed'

/** A live pane as the arco listener sees it, background panes without a window tab included. */
export type ArcoBoardLivePane = { worktreeId: string; tabId: string; leafId: string }

export type ArcoBoardSnapshot = {
  /** Grows with every change in main, so a page can drop a reply older than what it shows. */
  revision: number
  todos: TodoItem[]
  projects: BoardProject[]
  /** By paneKey; empty when the arco listener is down. */
  livePanes: Record<string, ArcoBoardLivePane>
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
  /** Board project for a task filed without one; the task keeps it afterwards. */
  projectId?: string
}

export type ArcoBoardOpenFrontResult =
  | { ok: true; paneKey: string; todo: TodoItem | null }
  | { ok: false; message: string }
