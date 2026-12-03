import type {
  ClaudeProjectAccount,
  ClaudeProjectAccountsState
} from '../../../shared/claude-project-accounts/claude-project-account-types'

/** Per-project Claude accounts; the renderer sees ids and names, never a token. */
export type ClaudeProjectAccountsApi = {
  getState: () => Promise<ClaudeProjectAccountsState>
  addAccount: (label: string, token: string) => Promise<ClaudeProjectAccount>
  removeAccount: (id: string) => Promise<void>
  setProjectAccount: (projectPath: string, accountId: string | null) => Promise<void>
  onChanged: (callback: (state: ClaudeProjectAccountsState) => void) => () => void
}
