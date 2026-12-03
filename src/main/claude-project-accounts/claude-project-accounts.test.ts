import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { importArco3ClaudeAccounts } from './arco3-claude-account-import'
import { claudeProjectAccountTokenPath } from './claude-project-account-files'
import {
  ClaudeProjectAccountService,
  installClaudeProjectAccounts
} from './claude-project-account-service'
import {
  CLAUDE_OAUTH_TOKEN_ENV,
  applyClaudeProjectAccountToPtySpawn
} from './claude-project-account-spawn-env'

const WORK_TOKEN = `sk-ant-oat01-${'w'.repeat(48)}`
const roots: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'claude-project-accounts-'))
  roots.push(dir)
  return dir
}
afterEach(() => {
  installClaudeProjectAccounts(null)
  for (const dir of roots.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function writeArco3Profile(dir: string): void {
  mkdirSync(join(dir, 'claude-accounts'), { recursive: true })
  writeFileSync(join(dir, 'claude-accounts', 'acct-work.token'), `${WORK_TOKEN}\n`)
  writeFileSync(
    join(dir, 'projects.json'),
    JSON.stringify({
      preferences: { claudeAccounts: [{ id: 'acct-work', label: 'Work', createdAt: 1 }] },
      projects: [
        { defaultCwd: '/p/work-a', claudeAccountId: 'acct-work' },
        { defaultCwd: '/p/work-b', claudeAccountId: 'acct-work' },
        { defaultCwd: '/p/personal', claudeAccountId: null }
      ]
    })
  )
}

describe('per-project Claude accounts', () => {
  it('imports Arco 3 once, owner-only, without replacing a choice made in Arco 4', async () => {
    const arco3 = tempDir()
    const dataDir = tempDir()
    writeArco3Profile(arco3)
    mkdirSync(join(dataDir, 'claude-project-accounts'), { recursive: true })
    writeFileSync(
      join(dataDir, 'claude-project-accounts', 'state.json'),
      JSON.stringify({ accounts: [], bindings: { '/p/work-b/': null } })
    )

    expect(await importArco3ClaudeAccounts({ dataDir, arco3ProfileDir: arco3 })).toEqual({
      outcome: 'imported',
      accounts: 1,
      bindings: 1
    })
    const tokenPath = claudeProjectAccountTokenPath(dataDir, 'acct-work')
    expect(readFileSync(tokenPath, 'utf8')).toBe(WORK_TOKEN)
    if (process.platform !== 'win32') {
      expect(statSync(tokenPath).mode & 0o777).toBe(0o600)
    }
    const stateFile = join(dataDir, 'claude-project-accounts', 'state.json')
    const afterFirst = readFileSync(stateFile, 'utf8')
    expect(JSON.parse(afterFirst).bindings).toEqual({
      '/p/work-b/': null,
      '/p/work-a': 'acct-work'
    })
    expect(afterFirst).not.toContain(WORK_TOKEN)

    expect(await importArco3ClaudeAccounts({ dataDir, arco3ProfileDir: arco3 })).toEqual({
      outcome: 'already-imported'
    })
    expect(readFileSync(stateFile, 'utf8')).toBe(afterFirst)
  })

  it("gives a bound project's terminals the token and strips it from every other terminal", async () => {
    const service = new ClaudeProjectAccountService({
      dataDir: tempDir(),
      arco3ProfileDir: null,
      getRepos: () => [{ id: 'repo-work', path: '/p/work', connectionId: null }]
    })
    installClaudeProjectAccounts(service)
    const account = await service.addAccount('Work', WORK_TOKEN)
    await service.setProjectAccount('/p/work', account.id)

    // A worktree outside the repo folder still belongs to the repo.
    const bound = { worktreeId: 'repo-work::/elsewhere/work-fix', env: {}, envToDelete: [] }
    await applyClaudeProjectAccountToPtySpawn(bound, '/elsewhere/work-fix')
    expect(bound.env).toMatchObject({ [CLAUDE_OAUTH_TOKEN_ENV]: WORK_TOKEN })
    expect(bound.envToDelete).not.toContain(CLAUDE_OAUTH_TOKEN_ENV)

    // An inherited token must not reach a project without an account, in env or through the daemon.
    const unbound = {
      worktreeId: 'repo-other::/p/other',
      env: { [CLAUDE_OAUTH_TOKEN_ENV]: WORK_TOKEN, PATH: '/bin' },
      envToDelete: []
    }
    await applyClaudeProjectAccountToPtySpawn(unbound, '/p/other')
    expect(JSON.stringify(unbound.env)).not.toContain(WORK_TOKEN)
    expect(unbound.envToDelete).toContain(CLAUDE_OAUTH_TOKEN_ENV)

    await service.removeAccount(account.id)
    const afterRemoval = { worktreeId: 'repo-work::/p/work', env: {}, envToDelete: [] }
    await applyClaudeProjectAccountToPtySpawn(afterRemoval, '/p/work')
    expect(JSON.stringify(afterRemoval.env)).not.toContain(WORK_TOKEN)
  })
})
