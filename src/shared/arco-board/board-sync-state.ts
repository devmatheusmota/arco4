// The board's Sync button: one run of the user's sync, and what the page shows of it.

/** Main pushes the state here when a run it waited on ends. */
export const ARCO_BOARD_SYNC_CHANNEL = 'arcoBoard:syncChanged'

/** Times are epoch milliseconds, of a run's start; null when unknown. */
export type ArcoBoardSyncState =
  | { status: 'unavailable' }
  | { status: 'running'; startedAt: number | null }
  | { status: 'idle'; lastRunAt: number | null }
  | { status: 'failed'; lastRunAt: number | null; error: string }
