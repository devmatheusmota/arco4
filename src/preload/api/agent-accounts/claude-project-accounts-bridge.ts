import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import {
  CLAUDE_PROJECT_ACCOUNTS_CHANGED_CHANNEL,
  type ClaudeProjectAccountsState
} from '../../../shared/claude-project-accounts/claude-project-account-types'

export const claudeProjectAccountsApi = {
  getState: () => ipcRenderer.invoke('claudeProjectAccounts:getState'),
  addAccount: (label, token) =>
    ipcRenderer.invoke('claudeProjectAccounts:addAccount', label, token),
  removeAccount: (id) => ipcRenderer.invoke('claudeProjectAccounts:removeAccount', id),
  setProjectAccount: (projectPath, accountId) =>
    ipcRenderer.invoke('claudeProjectAccounts:setProjectAccount', projectPath, accountId),
  onChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: ClaudeProjectAccountsState): void =>
      callback(state)
    ipcRenderer.on(CLAUDE_PROJECT_ACCOUNTS_CHANGED_CHANNEL, listener)
    return () => ipcRenderer.removeListener(CLAUDE_PROJECT_ACCOUNTS_CHANGED_CHANNEL, listener)
  }
} satisfies NonNullable<PreloadApi['claudeProjectAccounts']>
