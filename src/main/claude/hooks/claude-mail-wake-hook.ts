// Arco: an asyncRewake waiter in the Claude plugin, so orchestration mail wakes Claude as a system
// reminder instead of a notice typed into its prompt (where it lands in ↑ and ~/.claude/history.jsonl).
import type {
  HookDefinition,
  HooksConfig
} from '../../agent-hooks/installation/configuration/hook-config-schema'
import { claudeVersionReaches } from '../cli-capabilities/claude-hook-event-versions'

// asyncRewake plus the consecutive-wake cap that stops a looping waiter (2.1.333).
const MAIL_WAKE_FROM = '2.1.333'
// Claude enforces timeout on asyncRewake hooks; the waiter leaves on its own a little before.
const MAIL_WAKE_TIMEOUT_SECONDS = 7 * 24 * 60 * 60
// SessionStart arms the first waiter; Stop re-arms after a wake. A live waiter keeps the place.
const MAIL_WAKE_EVENTS = ['SessionStart', 'Stop'] as const

export const CLAUDE_MAIL_WAKE_COMMAND =
  '[ -n "${ORCA_TERMINAL_HANDLE-}" ] && [ -x "${ORCA_CLI_COMMAND-}" ] || exit 0; exec "$ORCA_CLI_COMMAND" front mail-wake'

const MAIL_WAKE_DEFINITION: HookDefinition = {
  hooks: [
    {
      type: 'command',
      command: CLAUDE_MAIL_WAKE_COMMAND,
      asyncRewake: true,
      timeout: MAIL_WAKE_TIMEOUT_SECONDS
    }
  ]
}

/** Windows keeps the typed notice: its hooks may run in PowerShell, where this command does not. */
export function withClaudeMailWake(
  hooks: NonNullable<HooksConfig['hooks']>,
  claudeVersion: string | null | undefined,
  platform: NodeJS.Platform = process.platform
): NonNullable<HooksConfig['hooks']> {
  if (platform === 'win32' || !claudeVersionReaches(claudeVersion, MAIL_WAKE_FROM)) {
    return hooks
  }
  const next = { ...hooks }
  for (const eventName of MAIL_WAKE_EVENTS) {
    next[eventName] = [...(next[eventName] ?? []), MAIL_WAKE_DEFINITION]
  }
  return next
}
