// The one board of this process: started once at startup, read by every consumer.
import { startArcoBoard, type ArcoBoard } from './arco-board'

let board: ArcoBoard | null = null
let starting: Promise<ArcoBoard> | null = null

/** Idempotent: every caller gets the same start; a failed start is retried by the next call. */
export function initArcoBoard(userDataDir: string): Promise<ArcoBoard> {
  starting ??= startArcoBoard({ userDataDir }).then(
    (started) => {
      board = started
      return started
    },
    (error: unknown) => {
      starting = null
      throw error
    }
  )
  return starting
}

export function getArcoBoard(): ArcoBoard | null {
  return board
}
