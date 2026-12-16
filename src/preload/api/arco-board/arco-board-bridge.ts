import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import type { ArcoAdoPullRequestReview } from '../../../shared/arco-board/ado-pull-request-review'
import {
  ARCO_BOARD_ADO_REVIEW_CHANNEL,
  ARCO_BOARD_CHANGED_CHANNEL,
  type ArcoBoardChange
} from '../../../shared/arco-board/arco-board-ipc-types'
import {
  ARCO_BOARD_SYNC_CHANNEL,
  type ArcoBoardSyncState
} from '../../../shared/arco-board/board-sync-state'

export const arcoBoardApi = {
  getSnapshot: () => ipcRenderer.invoke('arcoBoard:getSnapshot'),
  runRoute: (route, params) => ipcRenderer.invoke('arcoBoard:runRoute', route, params),
  openFront: (request) => ipcRenderer.invoke('arcoBoard:openFront', request),
  getAdoWorkItem: (ref) => ipcRenderer.invoke('arcoBoard:getAdoWorkItem', ref),
  resolveAdoReference: (ref) => ipcRenderer.invoke('arcoBoard:resolveAdoReference', ref),
  answerApproval: (decision) => ipcRenderer.invoke('arcoBoard:answerApproval', decision),
  concludeFront: (todoId) => ipcRenderer.invoke('arcoBoard:concludeFront', todoId),
  getEscutaInbox: () => ipcRenderer.invoke('arcoBoard:getEscutaInbox'),
  actOnEscutaItem: (itemId, action) =>
    ipcRenderer.invoke('arcoBoard:actOnEscutaItem', itemId, action),
  getSyncState: () => ipcRenderer.invoke('arcoBoard:getSyncState'),
  startSync: () => ipcRenderer.invoke('arcoBoard:startSync'),
  onSyncChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: ArcoBoardSyncState): void =>
      callback(state)
    ipcRenderer.on(ARCO_BOARD_SYNC_CHANNEL, listener)
    return () => ipcRenderer.removeListener(ARCO_BOARD_SYNC_CHANNEL, listener)
  },
  getAdoPullRequestReview: (ref) => ipcRenderer.invoke('arcoBoard:getAdoPullRequestReview', ref),
  onAdoPullRequestReview: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, review: ArcoAdoPullRequestReview): void =>
      callback(review)
    ipcRenderer.on(ARCO_BOARD_ADO_REVIEW_CHANNEL, listener)
    return () => ipcRenderer.removeListener(ARCO_BOARD_ADO_REVIEW_CHANNEL, listener)
  },
  onChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, change: ArcoBoardChange): void =>
      callback(change)
    ipcRenderer.on(ARCO_BOARD_CHANGED_CHANNEL, listener)
    return () => ipcRenderer.removeListener(ARCO_BOARD_CHANGED_CHANNEL, listener)
  }
} satisfies NonNullable<PreloadApi['arcoBoard']>
