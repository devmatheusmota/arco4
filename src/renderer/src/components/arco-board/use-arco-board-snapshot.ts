import React from 'react'
import { translate } from '@/i18n/i18n'
import type {
  ArcoBoardRouteName,
  ArcoBoardRouteResult,
  ArcoBoardSnapshot
} from '../../../../shared/arco-board/arco-board-ipc-types'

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

function unavailable(): { ok: false; message: string } {
  return {
    ok: false,
    message: translate(
      'arcoBoard.unavailable',
      'The task board is only available in the desktop app.'
    )
  }
}

/** Reads the board from main and re-reads it after every change, its own or another pane's. */
export function useArcoBoardSnapshot(): ArcoBoardSnapshotState {
  const [snapshot, setSnapshot] = React.useState<ArcoBoardSnapshot | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const newest = React.useRef(-1)
  const inFlight = React.useRef<Promise<void> | null>(null)
  const again = React.useRef(false)

  const reload = React.useCallback(() => {
    const api = window.api.arcoBoard
    if (!api) {
      setError(unavailable().message)
      return
    }
    // One read at a time; changes during it ask for exactly one more.
    if (inFlight.current) {
      again.current = true
      return
    }
    const read = async (): Promise<void> => {
      do {
        again.current = false
        try {
          const next = await api.getSnapshot()
          if (next.revision >= newest.current) {
            newest.current = next.revision
            setSnapshot(next)
            setError(null)
          }
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : String(caught))
        }
      } while (again.current)
    }
    inFlight.current = read().finally(() => {
      inFlight.current = null
    })
  }, [])

  React.useEffect(() => {
    reload()
    return window.api.arcoBoard?.onChanged(() => reload())
  }, [reload])

  const runRoute = React.useCallback(
    async (route: ArcoBoardRouteName, params: Record<string, unknown>) => {
      const api = window.api.arcoBoard
      if (!api) {
        return unavailable()
      }
      const result = await api.runRoute(route, params)
      if (result.ok) {
        reload()
      }
      return result
    },
    [reload]
  )

  return { snapshot, error, reload, runRoute }
}
