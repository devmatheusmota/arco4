import React from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { ArcoBoardSyncState } from '../../../../shared/arco-board/board-sync-state'

const UNAVAILABLE: ArcoBoardSyncState = { status: 'unavailable' }
// Main pushes the end of a run it started; a run it did not start (the app restarted mid-run) is read.
const RUNNING_READ_MS = 15_000

/** The board sync's state, read when the board opens and on focus; `start` runs it once. */
export function useArcoBoardSync(): { state: ArcoBoardSyncState; start: () => void } {
  const [state, setState] = React.useState<ArcoBoardSyncState>(UNAVAILABLE)
  const reload = React.useCallback(() => {
    void window.api.arcoBoard?.getSyncState?.().then(setState, () => setState(UNAVAILABLE))
  }, [])
  React.useEffect(() => {
    reload()
    window.addEventListener('focus', reload)
    const off = window.api.arcoBoard?.onSyncChanged?.(setState)
    return () => {
      window.removeEventListener('focus', reload)
      off?.()
    }
  }, [reload])
  const running = state.status === 'running'
  React.useEffect(
    () =>
      running
        ? installWindowVisibilityInterval({
            run: reload,
            intervalMs: RUNNING_READ_MS,
            slowWhileUnfocused: true
          })
        : undefined,
    [running, reload]
  )
  const start = React.useCallback(() => {
    const api = window.api.arcoBoard
    if (!api?.startSync) {
      return
    }
    setState({ status: 'running', startedAt: Date.now() })
    void api.startSync().then(setState, reload)
  }, [reload])
  return { state, start }
}
