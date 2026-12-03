// The one board main holds, shared by the arco listener (P1) and the board UI (P3): init at
// startup, read anywhere, close on quit.
import type { ArcoBoard } from './arco-board'

let board: ArcoBoard | null = null
let opening: Promise<ArcoBoard> | null = null

/** Opens the board under userData once; every later call gets the same board. */
export function initArcoBoard(userDataDir: string): Promise<ArcoBoard> {
  opening ??= import('./arco-board')
    .then(({ startArcoBoard }) => startArcoBoard({ userDataDir }))
    .then((opened) => {
      board = opened
      return opened
    })
    .catch((error: unknown) => {
      opening = null
      throw error
    })
  return opening
}

export function getArcoBoard(): ArcoBoard | null {
  return board
}

/** On quit: the board's journal, history and export writes land before the process goes. */
export async function closeArcoBoard(): Promise<void> {
  const pending = opening
  board = null
  opening = null
  if (!pending) {
    return
  }
  try {
    await (await pending).close()
  } catch (error) {
    console.error('[arco-board] closing the board failed', error)
  }
}
