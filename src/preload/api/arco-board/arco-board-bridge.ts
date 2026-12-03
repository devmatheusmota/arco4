import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import {
  ARCO_BOARD_CHANGED_CHANNEL,
  type ArcoBoardChange
} from '../../../shared/arco-board/arco-board-ipc-types'

export const arcoBoardApi = {
  getSnapshot: () => ipcRenderer.invoke('arcoBoard:getSnapshot'),
  runRoute: (route, params) => ipcRenderer.invoke('arcoBoard:runRoute', route, params),
  openFront: (request) => ipcRenderer.invoke('arcoBoard:openFront', request),
  getAdoWorkItem: (ref) => ipcRenderer.invoke('arcoBoard:getAdoWorkItem', ref),
  onChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, change: ArcoBoardChange): void =>
      callback(change)
    ipcRenderer.on(ARCO_BOARD_CHANGED_CHANNEL, listener)
    return () => ipcRenderer.removeListener(ARCO_BOARD_CHANGED_CHANNEL, listener)
  }
} satisfies NonNullable<PreloadApi['arcoBoard']>
