import type { ClaudeProjectAccountCredential } from './claude-project-account-service'
import { getClaudeProjectAccounts } from './claude-project-account-service'
import { CLAUDE_PROJECT_ACCOUNT_ENV } from '../../shared/claude-project-accounts/claude-project-account-types'

export const CLAUDE_OAUTH_TOKEN_ENV = 'CLAUDE_CODE_OAUTH_TOKEN'
// Background sessions run in Claude's shared daemon, which ignores the token and bills the default login.
const AGENT_VIEW_OFF_ENV = 'CLAUDE_CODE_DISABLE_AGENT_VIEW'
// Claude reports the default login's identity for every account; this attribute tells them apart.
const OTEL_RESOURCE_ATTRIBUTES_ENV = 'OTEL_RESOURCE_ATTRIBUTES'
const SUBSCRIPTION_ATTRIBUTE = 'subscription'

type PtySpawnEnvFields = { env?: Record<string, string>; envToDelete?: string[] }

/** OTEL-safe label: lowercase ASCII letters, digits, `_` and `-`; the id stands in for an empty one. */
export function claudeSubscriptionSlug(label: string, id: string): string {
  const slug = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || id.toLowerCase()
}

function withSubscriptionAttribute(inherited: string | undefined, slug: string): string {
  const kept = (inherited ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry && !entry.startsWith(`${SUBSCRIPTION_ATTRIBUTE}=`))
  return [...kept, `${SUBSCRIPTION_ATTRIBUTE}=${slug}`].join(',')
}

/**
 * A bound project's terminal gets its account's token; any other terminal loses an inherited one,
 * through envToDelete too, because the local provider and the daemon merge their own process env.
 */
export function withClaudeProjectAccountEnv(
  spawn: PtySpawnEnvFields,
  credential: ClaudeProjectAccountCredential | null,
  inheritedEnv: NodeJS.ProcessEnv = process.env
): PtySpawnEnvFields {
  if (!credential) {
    const env = spawn.env ? { ...spawn.env } : undefined
    const envToDelete = [...(spawn.envToDelete ?? [])]
    for (const key of [CLAUDE_OAUTH_TOKEN_ENV, CLAUDE_PROJECT_ACCOUNT_ENV]) {
      if (env) {
        delete env[key]
      }
      if (!envToDelete.includes(key)) {
        envToDelete.push(key)
      }
    }
    return { env, envToDelete }
  }
  const injected = [
    CLAUDE_OAUTH_TOKEN_ENV,
    CLAUDE_PROJECT_ACCOUNT_ENV,
    AGENT_VIEW_OFF_ENV,
    OTEL_RESOURCE_ATTRIBUTES_ENV
  ]
  const inheritedAttributes =
    spawn.env?.[OTEL_RESOURCE_ATTRIBUTES_ENV] ?? inheritedEnv[OTEL_RESOURCE_ATTRIBUTES_ENV]
  return {
    env: {
      ...spawn.env,
      [CLAUDE_OAUTH_TOKEN_ENV]: credential.token,
      [CLAUDE_PROJECT_ACCOUNT_ENV]: credential.id,
      [AGENT_VIEW_OFF_ENV]: '1',
      [OTEL_RESOURCE_ATTRIBUTES_ENV]: withSubscriptionAttribute(
        inheritedAttributes,
        claudeSubscriptionSlug(credential.label, credential.id)
      )
    },
    envToDelete: (spawn.envToDelete ?? []).filter((key) => !injected.includes(key))
  }
}

/** Gives a local terminal its project's Claude account; new terminals see a changed choice. */
export async function applyClaudeProjectAccountToPtySpawn(
  args: PtySpawnEnvFields & { worktreeId?: string; connectionId?: string | null },
  cwd: string | undefined
): Promise<void> {
  const service = getClaudeProjectAccounts()
  // SSH hosts keep their own login; a headless runtime has no account store.
  if (!service || args.connectionId) {
    return
  }
  await service.ready
  const next = withClaudeProjectAccountEnv(
    args,
    service.credentialForTerminal({ worktreeId: args.worktreeId, cwd })
  )
  args.env = next.env
  args.envToDelete = next.envToDelete
}
