// `orca todo notify`: an agent's word to him, raised as a desktop notice by the app's side of the
// board. The route only posts it here, so the board stays free of Electron.
export type BoardNotice = {
  title: string
  body: string
  worktreeId: string | null
  paneKey: string | null
}

const listeners = new Set<(notice: BoardNotice) => void>()

export function onBoardNotice(listener: (notice: BoardNotice) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** False when no app window listens (a headless runtime): nobody would see it. */
export function postBoardNotice(notice: BoardNotice): boolean {
  for (const listener of listeners) {
    listener(notice)
  }
  return listeners.size > 0
}
