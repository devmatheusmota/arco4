// What the board needs to know about fronts (Orca worktrees). board-fronts.ts builds it from the
// worktrees before a route runs; the detached directory knows none, as with every front closed.
import type { FrontTie } from '../../shared/arco-board/front-identity'
import type { TodoSessionOwner } from '../../shared/arco-board/task-types'

export const NO_SESSION_HERE =
  'Sem frente do Arco neste terminal: rode o comando dentro de uma frente, ou passe --session <frente>.'

export type SessionOwnerMatch = { owner: TodoSessionOwner } | { error: string }

export type SessionScope = {
  /** Worktree id of the calling front (ORCA_WORKTREE_ID), or null when unknown. */
  callerSessionId: string | null
  /** Directory the CLI ran in; the fallback for `current` without an id. */
  sessionCwd?: string
  /** Tab of the calling pane, on the caller front: on a project's own folder, the front itself. */
  callerTabId?: string | null
}

export type BoardSessionDirectory = {
  /**
   * `--session <ref>`: a worktree id, display name, branch or folder, or the tab id (or its first
   * 8 characters) of a tab on a project's own folder; `current`/`atual` is the caller. A project's
   * own folder is not a front: its owner names the tab (`tabId`), and the folder without one is an
   * error. A caller id with no open front resolves to an orphan owner `{id, cwd?, linkedAt}`.
   */
  resolveOwner(ref: string, scope: SessionScope): SessionOwnerMatch
  /** Whether the front is open now: only a live holder blocks a takeover. */
  isOpen(front: FrontTie): boolean
  /** Folder of the front, to file a task the way its caller's directory would. */
  cwdOf(sessionId: string): string | null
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
      return { error: `Nenhuma frente "${wanted}". Veja as frentes com orca worktree list.` }
    }
    const caller = scope.callerSessionId?.trim()
    return caller ? { owner: orphanOwner(caller, scope.sessionCwd) } : { error: NO_SESSION_HERE }
  },
  isOpen: () => false,
  cwdOf: () => null
}
