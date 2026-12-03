import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type {
  ClaudeProjectAccount,
  ClaudeProjectAccountsState
} from '../../shared/claude-project-accounts/claude-project-account-types'

const ACCOUNT_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const PRIVATE_FILE_MODE = 0o600
const PRIVATE_DIR_MODE = 0o700

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function claudeProjectAccountsDir(dataDir: string): string {
  return join(dataDir, 'claude-project-accounts')
}

export function isClaudeProjectAccountId(id: unknown): id is string {
  return typeof id === 'string' && ACCOUNT_ID_PATTERN.test(id)
}

export function claudeProjectAccountTokenPath(dataDir: string, id: string): string {
  if (!isClaudeProjectAccountId(id)) {
    throw new Error('The Claude account id is not valid.')
  }
  return join(claudeProjectAccountsDir(dataDir), 'tokens', `${id}.token`)
}

/** Trimmed token, or null when it cannot be one; never echo the value in errors or logs. */
export function normalizeClaudeOAuthToken(token: unknown): string | null {
  const value = typeof token === 'string' ? token.trim() : ''
  return value.length >= 20 && !/\s/.test(value) ? value : null
}

/** Owner-only from its first byte: the temp file is created 0600, then renamed over the target. */
export async function writePrivateFileAtomically(path: string, contents: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: PRIVATE_DIR_MODE })
  const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(tmp, contents, { encoding: 'utf8', mode: PRIVATE_FILE_MODE, flag: 'wx' })
    await rename(tmp, path)
  } catch (error) {
    await rm(tmp, { force: true })
    throw error
  }
}

export async function writeClaudeProjectAccountToken(
  dataDir: string,
  id: string,
  token: string
): Promise<void> {
  await writePrivateFileAtomically(claudeProjectAccountTokenPath(dataDir, id), token)
}

export async function readClaudeProjectAccountToken(
  dataDir: string,
  id: string
): Promise<string | null> {
  try {
    return normalizeClaudeOAuthToken(
      await readFile(claudeProjectAccountTokenPath(dataDir, id), 'utf8')
    )
  } catch {
    return null
  }
}

export async function deleteClaudeProjectAccountToken(dataDir: string, id: string): Promise<void> {
  await rm(claudeProjectAccountTokenPath(dataDir, id), { force: true })
}

function statePath(dataDir: string): string {
  return join(claudeProjectAccountsDir(dataDir), 'state.json')
}

function parseAccount(value: unknown): ClaudeProjectAccount | null {
  if (!isRecord(value)) {
    return null
  }
  const { id, label, createdAt } = value
  if (!isClaudeProjectAccountId(id) || typeof label !== 'string' || !label.trim()) {
    return null
  }
  return { id, label: label.trim(), createdAt: typeof createdAt === 'number' ? createdAt : 0 }
}

export function parseClaudeProjectAccountsState(raw: unknown): ClaudeProjectAccountsState {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {}
  const accounts = (Array.isArray(record.accounts) ? record.accounts : [])
    .map(parseAccount)
    .filter((account): account is ClaudeProjectAccount => account !== null)
  const bindings: Record<string, string | null> = {}
  const storedBindings: Record<string, unknown> = isRecord(record.bindings) ? record.bindings : {}
  for (const [path, accountId] of Object.entries(storedBindings)) {
    if (path.trim() && (accountId === null || isClaudeProjectAccountId(accountId))) {
      bindings[path] = accountId
    }
  }
  return { accounts, bindings }
}

/** A missing file is an empty store; an unreadable one throws so no write replaces it. */
export async function readClaudeProjectAccountsState(
  dataDir: string
): Promise<ClaudeProjectAccountsState> {
  let text: string
  try {
    text = await readFile(statePath(dataDir), 'utf8')
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') {
      return { accounts: [], bindings: {} }
    }
    throw error
  }
  return parseClaudeProjectAccountsState(JSON.parse(text))
}

export async function writeClaudeProjectAccountsState(
  dataDir: string,
  state: ClaudeProjectAccountsState
): Promise<void> {
  await writePrivateFileAtomically(
    statePath(dataDir),
    `${JSON.stringify({ version: 1, ...state }, null, 2)}\n`
  )
}
