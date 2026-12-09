// A Claude session whose Arco hook waits on its pane's orchestration mail wakes by itself, so the
// mailbox never types the "You have N orchestration message(s)" notice into its prompt (and history).
import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import type { OrchestrationMailboxTerminal } from '../runtime/orchestration/mailbox/routing/mailbox-owner'

type StatusRows = () => readonly AgentStatusIpcPayload[]

const wakingSessionByPane = new Map<string, string>()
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
  wakingSessionByPane.set(paneKey, claudeSession)
  return { live: true }
}

/** True while the pane's live agent is the very Claude session that registered its hook waiter. */
export function claudeWakesOnMail(paneKeys: readonly string[]): boolean {
  const registered = paneKeys.filter((paneKey) => wakingSessionByPane.has(paneKey))
  if (registered.length === 0 || !readStatusRows) {
    return false
  }
  const rows = readStatusRows()
  return registered.some((paneKey) => {
    const row = rows.find((entry) => entry.paneKey === paneKey)
    return (
      row?.agentType === 'claude' && row.providerSession?.id === wakingSessionByPane.get(paneKey)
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
