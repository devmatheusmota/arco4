import React from 'react'
import { translate } from '@/i18n/i18n'
import type {
  ArcoBoardRouteName,
  ArcoBoardRouteResult,
  ArcoBoardSnapshot
} from '../../../../shared/arco-board/arco-board-ipc-types'
import type { ArcoApprovalRequest } from '../../../../shared/arco-board/approval-types'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import {
  readArcoBoardSnapshot,
  reloadArcoBoardSnapshot,
  subscribeArcoBoardSnapshot
} from './arco-board-snapshot-store'

export type ArcoBoardSnapshotState = {
  snapshot: ArcoBoardSnapshot | null
  /** Set when the board could not be read; the page shows it with a retry. */
  error: string | null
  reload: () => Promise<void>
  runRoute: (
    route: ArcoBoardRouteName,
    params: Record<string, unknown>
  ) => Promise<ArcoBoardRouteResult>
}

function unavailableMessage(): string {
  return translate('arcoBoard.unavailable', 'The task board is only available in the desktop app.')
}

const subscribe = (listener: () => void): (() => void) =>
  subscribeArcoBoardSnapshot(listener, unavailableMessage)
const reload = (): Promise<void> => reloadArcoBoardSnapshot(unavailableMessage)

/** Reads the board from main and re-reads it after every change, its own or another pane's. */
export function useArcoBoardSnapshot(): ArcoBoardSnapshotState {
  const { snapshot, error } = React.useSyncExternalStore(subscribe, readArcoBoardSnapshot)

  const runRoute = React.useCallback(
    async (route: ArcoBoardRouteName, params: Record<string, unknown>) => {
      const api = window.api.arcoBoard
      if (!api) {
        return { ok: false as const, message: unavailableMessage() }
      }
      const result = await api.runRoute(route, params)
      if (result.ok) {
        void reload()
      }
      return result
    },
    []
  )

  return { snapshot, error, reload, runRoute }
}

const isOpenTask = (todo: TodoItem): boolean => todo.status !== 'done' && !todo.completed

const outranks = (a: TodoItem, b: TodoItem): boolean =>
  isOpenTask(a) !== isOpenTask(b)
    ? isOpenTask(a)
    : (a.session?.linkedAt ?? 0) > (b.session?.linkedAt ?? 0)

export type BoardTaskFront = { id: string; isMainWorktree: boolean }

/**
 * The board task a front works on: an open one before a done one, the newest tie first. A project's
 * own folder is no front; on it, `tabId` names the terminal tab whose task is wanted.
 */
export function frontBoardTask(
  snapshot: ArcoBoardSnapshot | null,
  front: BoardTaskFront,
  tabId: string | null = null
): TodoItem | null {
  if (front.isMainWorktree && !tabId) {
    return null
  }
  let found: TodoItem | null = null
  for (const todo of snapshot?.todos ?? []) {
    const tied =
      todo.session?.id === front.id && (!front.isMainWorktree || todo.session.tabId === tabId)
    if (tied && (!found || outranks(todo, found))) {
      found = todo
    }
  }
  return found
}

/** For a front's card; null outside the desktop app and for a front no task is tied to. */
const NO_APPROVALS: readonly ArcoApprovalRequest[] = []

/** The ok requests a front's agents wait on; on a project's own folder, those of the tab in view. */
export function useFrontApprovals(
  worktreeId: string,
  tabId: string | null = null
): readonly ArcoApprovalRequest[] {
  const all = React.useSyncExternalStore(
    subscribe,
    () => readArcoBoardSnapshot().snapshot?.approvals ?? NO_APPROVALS
  )
  return React.useMemo(
    () =>
      all.filter(
        (request) =>
          request.front.worktreeId === worktreeId &&
          (!tabId || Boolean(request.front.paneKey?.startsWith(`${tabId}:`)))
      ),
    [all, worktreeId, tabId]
  )
}

/** Every ok request waiting on him, for the board's "Needs you". */
export function useArcoApprovals(): readonly ArcoApprovalRequest[] {
  return React.useSyncExternalStore(
    subscribe,
    () => readArcoBoardSnapshot().snapshot?.approvals ?? NO_APPROVALS
  )
}

export function useFrontBoardTask(
  front: BoardTaskFront,
  tabId: string | null = null
): TodoItem | null {
  const { id, isMainWorktree } = front
  return React.useSyncExternalStore(subscribe, () =>
    frontBoardTask(readArcoBoardSnapshot().snapshot, { id, isMainWorktree }, tabId)
  )
}
