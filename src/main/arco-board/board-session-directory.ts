// What the board needs to know about panes. P1 (the pane/MCP layer) implements it at integration;
// until then the detached directory knows no panes, which is how Arco 3 behaves with all panes closed.
import { normalizePaneRef } from '../../shared/arco-board/todo-ref-match'
import type { TodoSessionOwner } from '../../shared/arco-board/task-types'

export const NO_SESSION_HERE =
  'Sem sessão do Arco neste terminal: rode o comando dentro de uma sessão, ou passe --session <id>.'

export type SessionOwnerMatch = { owner: TodoSessionOwner } | { error: string }

export type SessionScope = {
  /** ARCO_SESSION_ID of the calling pane (opaque string), or null when unknown. */
  callerSessionId: string | null
  /** Directory the CLI ran in; the fallback for `current` without an id. */
  sessionCwd?: string
}

export type BoardSessionDirectory = {
  /**
   * `--session <ref>`: pa-N, full id or unique id prefix; `current`/`atual` is the caller.
   * A caller id with no open pane resolves to an orphan owner `{id, cwd?, linkedAt}` (Arco 3 rule).
   * Errors carry the Arco 3 matchSession wording.
   */
  resolveOwner(ref: string, scope: SessionScope): SessionOwnerMatch
  /** Whether a pane with this id is open now: only a live holder blocks a takeover. */
  isOpen(sessionId: string): boolean
  /** Working directory of the pane, to file a task the way its caller's directory would. */
  cwdOf(sessionId: string): string | null
  /** Whether a pane answers to this `pa-N` (the "is a pane, not a task" refusal). */
  hasPaneRef(paneRef: string): boolean
}

function isCurrentWord(ref: string): boolean {
  const word = ref.trim().toLowerCase()
  return word === 'current' || word === 'atual'
}

export function orphanOwner(id: string, cwd?: string): TodoSessionOwner {
  const where = cwd?.trim()
  return { id, ...(where ? { cwd: where } : {}), linkedAt: Date.now() }
}

export const detachedSessionDirectory: BoardSessionDirectory = {
  resolveOwner(ref, scope) {
    const wanted = ref.trim()
    if (wanted && !isCurrentWord(wanted)) {
      const paneRef = normalizePaneRef(wanted)
      return {
        error: paneRef
          ? `Nenhuma sessão do Arco com a referência ${paneRef}.`
          : `Nenhuma sessão do Arco com o id "${wanted}".`
      }
    }
    const caller = scope.callerSessionId?.trim()
    return caller ? { owner: orphanOwner(caller, scope.sessionCwd) } : { error: NO_SESSION_HERE }
  },
  isOpen: () => false,
  cwdOf: () => null,
  hasPaneRef: () => false
}
