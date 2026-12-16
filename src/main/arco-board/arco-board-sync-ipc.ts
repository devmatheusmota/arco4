// The board's Sync button: the state of the user's sync, and starting one run of it.
import { BrowserWindow, ipcMain } from 'electron'
import {
  ARCO_BOARD_SYNC_CHANNEL,
  type ArcoBoardSyncState
} from '../../shared/arco-board/board-sync-state'
import { readBoardSync, startBoardSync } from './board-sync-bridge'

function sendSyncState(state: ArcoBoardSyncState): void {
  for (const target of BrowserWindow.getAllWindows()) {
    if (!target.isDestroyed() && !target.webContents.isDestroyed()) {
      target.webContents.send(ARCO_BOARD_SYNC_CHANNEL, state)
    }
  }
}

export function registerArcoBoardSyncHandlers(): void {
  ipcMain.handle('arcoBoard:getSyncState', (): Promise<ArcoBoardSyncState> => readBoardSync())
  ipcMain.handle('arcoBoard:startSync', (): Promise<ArcoBoardSyncState> =>
    startBoardSync(sendSyncState)
  )
}
