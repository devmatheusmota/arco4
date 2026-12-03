import { homedir } from 'node:os'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { findClaudeProjectBindingKey } from '../../shared/claude-project-accounts/claude-project-account-resolution'
import {
  claudeProjectAccountsDir,
  isClaudeProjectAccountId,
  isRecord,
  normalizeClaudeOAuthToken,
  readClaudeProjectAccountsState,
  writeClaudeProjectAccountToken,
  writeClaudeProjectAccountsState,
  writePrivateFileAtomically
} from './claude-project-account-files'

export type Arco3ClaudeAccountImportResult =
  | { outcome: 'imported'; accounts: number; bindings: number }
  | { outcome: 'already-imported' }
  | { outcome: 'no-source' }

/** Arco 3's default profile on Linux; other platforms never ran it. */
export function defaultArco3ProfileDir(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env
): string | null {
  if (platform !== 'linux') {
    return null
  }
  const dataHome = env.XDG_DATA_HOME?.trim() || join(homedir(), '.local', 'share')
  return join(dataHome, 'com.mota.arco', 'profiles', 'default')
}

function importMarkerPath(dataDir: string): string {
  return join(claudeProjectAccountsDir(dataDir), 'arco3-import.json')
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false
  )
}

type Arco3Profile = {
  accounts: { id: string; label: string; createdAt: number }[]
  projects: { path: string; accountId: string }[]
}

function parseArco3Profile(raw: unknown): Arco3Profile {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {}
  const preferences: Record<string, unknown> = isRecord(record.preferences)
    ? record.preferences
    : {}
  const accounts: Arco3Profile['accounts'] = []
  for (const entry of Array.isArray(preferences.claudeAccounts) ? preferences.claudeAccounts : []) {
    const { id, label, createdAt }: Record<string, unknown> = isRecord(entry) ? entry : {}
    if (isClaudeProjectAccountId(id) && typeof label === 'string' && label.trim()) {
      accounts.push({ id, label: label.trim(), createdAt: Number(createdAt) || Date.now() })
    }
  }
  const projects: Arco3Profile['projects'] = []
  for (const entry of Array.isArray(record.projects) ? record.projects : []) {
    const { defaultCwd, claudeAccountId }: Record<string, unknown> = isRecord(entry) ? entry : {}
    if (
      typeof defaultCwd === 'string' &&
      defaultCwd.trim() &&
      isClaudeProjectAccountId(claudeAccountId)
    ) {
      projects.push({ path: defaultCwd.trim(), accountId: claudeAccountId })
    }
  }
  return { accounts, projects }
}

/**
 * Copies Arco 3's extra Claude accounts and each project's choice, once. Reads Arco 3 only; an
 * account or project binding already present in Arco 4 wins over what Arco 3 has.
 */
export async function importArco3ClaudeAccounts(input: {
  dataDir: string
  arco3ProfileDir: string | null
}): Promise<Arco3ClaudeAccountImportResult> {
  const { dataDir, arco3ProfileDir } = input
  if (await exists(importMarkerPath(dataDir))) {
    return { outcome: 'already-imported' }
  }
  if (!arco3ProfileDir) {
    return { outcome: 'no-source' }
  }
  let profileText: string
  try {
    profileText = await readFile(join(arco3ProfileDir, 'projects.json'), 'utf8')
  } catch {
    return { outcome: 'no-source' }
  }
  const profile = parseArco3Profile(JSON.parse(profileText))
  const state = await readClaudeProjectAccountsState(dataDir)
  const known = new Set(state.accounts.map((account) => account.id))
  let importedAccounts = 0
  for (const account of profile.accounts) {
    if (known.has(account.id)) {
      continue
    }
    const token = await readFile(
      join(arco3ProfileDir, 'claude-accounts', `${account.id}.token`),
      'utf8'
    )
      .then(normalizeClaudeOAuthToken)
      .catch(() => null)
    if (!token) {
      continue
    }
    await writeClaudeProjectAccountToken(dataDir, account.id, token)
    state.accounts.push(account)
    known.add(account.id)
    importedAccounts += 1
  }
  let importedBindings = 0
  for (const project of profile.projects) {
    if (
      !known.has(project.accountId) ||
      findClaudeProjectBindingKey(state.bindings, project.path)
    ) {
      continue
    }
    state.bindings[project.path] = project.accountId
    importedBindings += 1
  }
  await writeClaudeProjectAccountsState(dataDir, state)
  await writePrivateFileAtomically(
    importMarkerPath(dataDir),
    `${JSON.stringify({ importedAt: Date.now(), accounts: importedAccounts, bindings: importedBindings })}\n`
  )
  return { outcome: 'imported', accounts: importedAccounts, bindings: importedBindings }
}
