import React from 'react'
import { translate } from '@/i18n/i18n'
import type {
  ArcoBoardRouteName,
  ArcoBoardRouteResult,
  ArcoBoardSnapshot
} from '../../../../shared/arco-board/arco-board-ipc-types'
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
  reload: () => void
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
const reload = (): void => reloadArcoBoardSnapshot(unavailableMessage)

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
        reload()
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

/** The board task a front works on: an open one before a done one, the newest tie first. */
export function frontBoardTask(
  snapshot: ArcoBoardSnapshot | null,
  frontId: string
): TodoItem | null {
  let found: TodoItem | null = null
  for (const todo of snapshot?.todos ?? []) {
    if (todo.session?.id === frontId && (!found || outranks(todo, found))) {
      found = todo
    }
  }
  return found
}

/** For a front's card; null outside the desktop app and for a front no task is tied to. */
export function useFrontBoardTask(frontId: string): TodoItem | null {
  return React.useSyncExternalStore(subscribe, () =>
    frontBoardTask(readArcoBoardSnapshot().snapshot, frontId)
  )
}
