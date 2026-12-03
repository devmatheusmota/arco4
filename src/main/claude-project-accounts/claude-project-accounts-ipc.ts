import { BrowserWindow, ipcMain } from 'electron'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import {
  CLAUDE_PROJECT_ACCOUNTS_CHANGED_CHANNEL,
  type ClaudeProjectAccountsState
} from '../../shared/claude-project-accounts/claude-project-account-types'
import type { Repo } from '../../shared/repository/repo-types'
import type { RateLimitService } from '../rate-limits/service/rate-limit-service'
import { defaultArco3ProfileDir } from './arco3-claude-account-import'
import {
  ClaudeProjectAccountService,
  installClaudeProjectAccounts
} from './claude-project-account-service'
import { ClaudeProjectAccountUsageReader } from './claude-project-account-usage'

function broadcastClaudeProjectAccounts(state: ClaudeProjectAccountsState): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send(CLAUDE_PROJECT_ACCOUNTS_CHANGED_CHANNEL, state)
    }
  }
}

/** Loads the store (importing Arco 3's accounts once) before any terminal can spawn. */
export function registerClaudeProjectAccounts(
  store: { getRepos: () => readonly Repo[] },
  rateLimits: Pick<
    RateLimitService,
    'setClaudeProjectAccountUsageSource' | 'claudeProjectAccountsChanged'
  >
): void {
  const service = new ClaudeProjectAccountService({
    dataDir: getAppEnvironment().getPath('userData'),
    arco3ProfileDir: defaultArco3ProfileDir(),
    getRepos: () => store.getRepos()
  })
  installClaudeProjectAccounts(service)
  service.onChange(broadcastClaudeProjectAccounts)
  // Usage rows in the status bar, read on the usage poll's cadence.
  const usage = new ClaudeProjectAccountUsageReader({
    listAccounts: () => service.getState().accounts,
    readToken: (id) => service.accountToken(id)
  })
  void service.ready.then(() => rateLimits.setClaudeProjectAccountUsageSource(usage))
  service.onChange(() => rateLimits.claudeProjectAccountsChanged())
  ipcMain.handle('claudeProjectAccounts:getState', async () => {
    await service.ready
    return service.getState()
  })
  ipcMain.handle('claudeProjectAccounts:addAccount', (_event, label: unknown, token: unknown) =>
    service.addAccount(label, token)
  )
  ipcMain.handle('claudeProjectAccounts:removeAccount', (_event, id: unknown) =>
    service.removeAccount(id)
  )
  ipcMain.handle(
    'claudeProjectAccounts:setProjectAccount',
    (_event, projectPath: unknown, accountId: unknown) =>
      service.setProjectAccount(projectPath, accountId)
  )
}
