import { randomBytes } from 'node:crypto'
import type { Repo } from '../../shared/repository/repo-types'
import type {
  ClaudeProjectAccount,
  ClaudeProjectAccountsState
} from '../../shared/claude-project-accounts/claude-project-account-types'
import {
  findClaudeProjectBindingKey,
  resolveClaudeProjectBinding
} from '../../shared/claude-project-accounts/claude-project-account-resolution'
import { splitWorktreeIdForFilesystem } from '../../shared/worktree/id'
import { importArco3ClaudeAccounts } from './arco3-claude-account-import'
import {
  deleteClaudeProjectAccountToken,
  isClaudeProjectAccountId,
  normalizeClaudeOAuthToken,
  readClaudeProjectAccountToken,
  readClaudeProjectAccountsState,
  writeClaudeProjectAccountToken,
  writeClaudeProjectAccountsState
} from './claude-project-account-files'

export type ClaudeProjectAccountCredential = { id: string; label: string; token: string }

type ProjectRepo = Pick<Repo, 'id' | 'path' | 'connectionId'>

/** Extra Claude subscriptions chosen per project; tokens never leave the main process. */
export class ClaudeProjectAccountService {
  readonly ready: Promise<void>
  private state: ClaudeProjectAccountsState = { accounts: [], bindings: {} }
  private readonly tokens = new Map<string, string>()
  private loadFailed = false
  private mutations: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<(state: ClaudeProjectAccountsState) => void>()

  constructor(
    private readonly options: {
      dataDir: string
      arco3ProfileDir: string | null
      getRepos: () => readonly ProjectRepo[]
    }
  ) {
    this.ready = this.load()
  }

  private async load(): Promise<void> {
    const { dataDir, arco3ProfileDir } = this.options
    try {
      await importArco3ClaudeAccounts({ dataDir, arco3ProfileDir })
    } catch (error) {
      console.warn('[claude-project-accounts] Arco 3 import failed:', describeError(error))
    }
    try {
      this.state = await readClaudeProjectAccountsState(dataDir)
    } catch (error) {
      // Refuse writes rather than replace a store we could not read.
      this.loadFailed = true
      console.warn(
        '[claude-project-accounts] Could not read the account store:',
        describeError(error)
      )
      return
    }
    for (const account of this.state.accounts) {
      const token = await readClaudeProjectAccountToken(dataDir, account.id)
      if (token) {
        this.tokens.set(account.id, token)
      }
    }
  }

  getState(): ClaudeProjectAccountsState {
    return {
      accounts: this.state.accounts.map((account) => ({ ...account })),
      bindings: { ...this.state.bindings }
    }
  }

  /** For the usage probe only; the token stays in the main process. */
  accountToken(id: string): string | null {
    return this.tokens.get(id) ?? null
  }

  onChange(listener: (state: ClaudeProjectAccountsState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Null runs the default login. A bound account without its token throws: the wrong bill is silent. */
  credentialForTerminal(terminal: {
    worktreeId?: string
    cwd?: string
  }): ClaudeProjectAccountCredential | null {
    const worktree = terminal.worktreeId ? splitWorktreeIdForFilesystem(terminal.worktreeId) : null
    const repo = worktree
      ? this.options.getRepos().find((entry) => entry.id === worktree.repoId && !entry.connectionId)
      : undefined
    const binding = resolveClaudeProjectBinding(this.state.bindings, [
      repo?.path,
      worktree?.worktreePath,
      terminal.cwd
    ])
    if (!binding?.accountId) {
      return null
    }
    const account = this.state.accounts.find((entry) => entry.id === binding.accountId)
    const token = account ? this.tokens.get(account.id) : undefined
    if (!account || !token) {
      throw new Error(
        'The Claude account this project uses has no saved token. Add it again in Settings > Accounts, or set the project back to Default.'
      )
    }
    return { id: account.id, label: account.label, token }
  }

  addAccount(label: unknown, token: unknown): Promise<ClaudeProjectAccount> {
    return this.mutate(async () => {
      const name = typeof label === 'string' ? label.trim() : ''
      if (!name) {
        throw new Error('Give the Claude account a name.')
      }
      const value = normalizeClaudeOAuthToken(token)
      if (!value) {
        throw new Error('Paste the whole token that `claude setup-token` printed.')
      }
      const account = {
        id: randomBytes(9).toString('base64url'),
        label: name,
        createdAt: Date.now()
      }
      await writeClaudeProjectAccountToken(this.options.dataDir, account.id, value)
      this.tokens.set(account.id, value)
      this.state.accounts.push(account)
      return account
    })
  }

  removeAccount(id: unknown): Promise<void> {
    return this.mutate(async () => {
      if (!isClaudeProjectAccountId(id)) {
        throw new Error('The Claude account id is not valid.')
      }
      await deleteClaudeProjectAccountToken(this.options.dataDir, id)
      this.tokens.delete(id)
      this.state.accounts = this.state.accounts.filter((account) => account.id !== id)
      // Projects on the removed account go back to the default login.
      for (const [path, accountId] of Object.entries(this.state.bindings)) {
        if (accountId === id) {
          delete this.state.bindings[path]
        }
      }
    })
  }

  setProjectAccount(projectPath: unknown, accountId: unknown): Promise<void> {
    return this.mutate(async () => {
      if (typeof projectPath !== 'string' || !projectPath.trim()) {
        throw new Error('The project path is missing.')
      }
      const chosen =
        accountId === null
          ? null
          : this.state.accounts.find((account) => account.id === accountId)?.id
      if (chosen === undefined) {
        throw new Error('That Claude account no longer exists.')
      }
      const existing = findClaudeProjectBindingKey(this.state.bindings, projectPath)
      if (existing) {
        delete this.state.bindings[existing]
      }
      this.state.bindings[projectPath.trim()] = chosen
    })
  }

  private mutate<T>(change: () => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      await this.ready
      if (this.loadFailed) {
        throw new Error('The Claude account store could not be read; nothing was changed.')
      }
      const result = await change()
      await writeClaudeProjectAccountsState(this.options.dataDir, this.state)
      const snapshot = this.getState()
      for (const listener of this.listeners) {
        listener(snapshot)
      }
      return result
    }
    const next = this.mutations.then(run, run)
    this.mutations = next.catch(() => {})
    return next
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

let installed: ClaudeProjectAccountService | null = null

export function installClaudeProjectAccounts(
  service: ClaudeProjectAccountService | null
): ClaudeProjectAccountService | null {
  installed = service
  return service
}

/** Null outside the desktop process: a headless runtime has no account store. */
export function getClaudeProjectAccounts(): ClaudeProjectAccountService | null {
  return installed
}
