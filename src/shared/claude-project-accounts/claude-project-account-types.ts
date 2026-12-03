/** An extra Claude subscription; its token stays in the main process. */
export type ClaudeProjectAccount = {
  id: string
  label: string
  createdAt: number
}

export type ClaudeProjectAccountsState = {
  accounts: ClaudeProjectAccount[]
  /** Project root path to account id; null pins the default login under a bound parent folder. */
  bindings: Record<string, string | null>
}

export const CLAUDE_PROJECT_ACCOUNTS_CHANGED_CHANNEL = 'claudeProjectAccounts:changed'
