// A Claude session whose Arco hook waits on its pane's orchestration mail wakes by itself, so the
// mailbox never types the "You have N orchestration message(s)" notice into its prompt (and history).
import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import type { OrchestrationMailboxTerminal } from '../runtime/orchestration/mailbox/routing/mailbox-owner'

type StatusRows = () => readonly AgentStatusIpcPayload[]
type Waiter = { claudeSession: string; seenAt: number }

// A live waiter checks in at least once a minute; past this, a resting pane gets the typed notice
// again, so mail never waits on a waiter that died or outlived its hook.
const WAITER_SILENCE_MS = 3 * 60_000

const waiterByPane = new Map<string, Waiter>()
let readStatusRows: StatusRows | null = null

/** Registers the waiter; false once the pane runs another agent or session, so that waiter quits. */
export function noteClaudeMailWake(
  paneKey: string,
  claudeSession: string,
  rows: StatusRows
): { live: boolean } {
  readStatusRows = rows
  const row = rows().find((entry) => entry.paneKey === paneKey)
  const session = row?.providerSession?.id
  if (row && (row.agentType !== 'claude' || (session !== undefined && session !== claudeSession))) {
    return { live: false }
  }
  waiterByPane.set(paneKey, { claudeSession, seenAt: Date.now() })
  return { live: true }
}

/** True while the pane's live agent is the Claude session whose hook waiter checked in lately, or
 *  is mid-turn: a turn the waiter woke runs until its Stop arms the next waiter. */
export function claudeWakesOnMail(paneKeys: readonly string[]): boolean {
  const registered = paneKeys.filter((paneKey) => waiterByPane.has(paneKey))
  if (registered.length === 0 || !readStatusRows) {
    return false
  }
  const rows = readStatusRows()
  const now = Date.now()
  return registered.some((paneKey) => {
    const waiter = waiterByPane.get(paneKey)
    const row = rows.find((entry) => entry.paneKey === paneKey)
    return (
      waiter !== undefined &&
      row?.agentType === 'claude' &&
      row.providerSession?.id === waiter.claudeSession &&
      (now - waiter.seenAt < WAITER_SILENCE_MS || row.state === 'working')
    )
  })
}

/** The waiter peeks the mailbox a plain `orca orchestration check` reads; other Runs' mail is still typed. */
export function claudeWakesOnMailbox(
  terminal: OrchestrationMailboxTerminal,
  mailboxHandle: string,
  owner: { resolve: (terminal: OrchestrationMailboxTerminal) => string | null }
): boolean {
  return claudeWakesOnMail(terminal.paneKeys) && mailboxHandle === owner.resolve(terminal)
}
