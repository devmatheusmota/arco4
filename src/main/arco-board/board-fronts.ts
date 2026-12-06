// A front is an Orca worktree, or a terminal tab on a project's own folder. The board reads them
// through the runtime before a route runs, so `--session current`, a live holder and the project a
// front belongs to answer synchronously.
import { TAB_REFERENCE_LENGTH, tabMatchesReference } from '../../shared/arco-board/front-reference'
import type { BoardProject, TodoSessionOwner } from '../../shared/arco-board/task-types'
import type { RuntimeWorktreeRecord } from '../../shared/worktree/catalog/runtime-worktree-contracts'
import { projectOwningCwd, sameCwd } from './board-project-resolution'
import {
  NO_SESSION_HERE,
  orphanOwner,
  type BoardSessionDirectory,
  type SessionOwnerMatch,
  type SessionScope
} from './board-session-directory'
import { orcaRuntimeCall, type OrcaRuntimeCall } from './orca-runtime-call'

export type BoardFront = Pick<
  RuntimeWorktreeRecord,
  'id' | 'repoId' | 'path' | 'displayName' | 'branch' | 'isMainWorktree' | 'isArchived'
> &
  Partial<Pick<RuntimeWorktreeRecord, 'linkedAzureDevOpsPR' | 'linkedItems'>>

/** A live terminal as `terminal.list` reports it; a tab with split panes has one per pane. */
export type FrontTerminal = {
  handle: string
  worktreeId: string
  tabId?: string
  title: string | null
  paneTitle?: string
}

const FRONT_LIST_LIMIT = 2000

const FOLDER_IS_NO_FRONT: SessionOwnerMatch = {
  error:
    'A pasta do projeto não é uma frente: nela, a frente é a aba. Rode o comando numa aba do app, ou passe a referência da aba (os 8 caracteres da pílula ao lado das abas).'
}

export async function readBoardFronts(
  call: OrcaRuntimeCall = orcaRuntimeCall
): Promise<BoardFront[]> {
  const answer = await call<{ worktrees?: BoardFront[] }>('worktree.list', {
    limit: FRONT_LIST_LIMIT
  })
  return answer.worktrees ?? []
}

/** The pane of a front that runs an agent: its tab on a project folder, else any of the worktree's. */
export function frontAgentTerminal(
  terminals: readonly (FrontTerminal & { agentIdentity?: string })[],
  worktreeId: string,
  tabId?: string | null
): string | null {
  return (
    terminals.find(
      (row) => row.worktreeId === worktreeId && (!tabId || row.tabId === tabId) && row.agentIdentity
    )?.handle ?? null
  )
}

export async function readFrontTerminals(
  call: OrcaRuntimeCall = orcaRuntimeCall
): Promise<FrontTerminal[]> {
  const answer = await call<{ terminals?: FrontTerminal[] }>('terminal.list', {
    includePreview: false
  })
  return answer.terminals ?? []
}

/** The board project of a front: mapped to its repo, else at its repo's root, else owning its path. */
export function boardProjectForFront(
  projects: readonly BoardProject[],
  fronts: readonly BoardFront[],
  front: BoardFront
): BoardProject | null {
  const root = fronts.find((item) => item.repoId === front.repoId && item.isMainWorktree)?.path
  return (
    projects.find((project) => project.orcaRepoId === front.repoId) ??
    (root
      ? projects.find((project) => project.defaultCwd && sameCwd(project.defaultCwd, root))
      : undefined) ??
    projectOwningCwd(projects, front.path)
  )
}

/** `tabId` names the tab when the front is a project's own folder; elsewhere it is dropped. */
export function frontOwner(
  projects: readonly BoardProject[],
  fronts: readonly BoardFront[],
  front: BoardFront,
  agent?: string,
  tabId?: string | null
): TodoSessionOwner {
  const project = boardProjectForFront(projects, fronts, front)
  return {
    id: front.id,
    ...(front.isMainWorktree && tabId ? { tabId } : {}),
    ...(project ? { projectId: project.id } : {}),
    ...(agent ? { agent } : {}),
    ...(front.displayName ? { name: front.displayName } : {}),
    cwd: front.path,
    linkedAt: Date.now()
  }
}

/** By id, then a unique display name, branch or folder name (case-insensitive). */
export function findFront(
  fronts: readonly BoardFront[],
  raw: string
): { front: BoardFront } | { error: string } {
  const ref = raw.trim().replace(/^id:/, '')
  const exact = fronts.find((front) => front.id === ref)
  if (exact) {
    return { front: exact }
  }
  const wanted = ref.toLowerCase()
  const folder = (path: string): string =>
    path.split(/[\\/]/).findLast((part) => part.length > 0) ?? ''
  const matches = fronts.filter(
    (front) =>
      front.displayName?.toLowerCase() === wanted ||
      front.branch?.replace(/^refs\/heads\//, '').toLowerCase() === wanted ||
      folder(front.path).toLowerCase() === wanted
  )
  if (matches.length === 1) {
    return { front: matches[0]! }
  }
  if (matches.length > 1) {
    return {
      error: `"${raw}" corresponde a ${matches.length} frentes: ${matches
        .slice(0, 3)
        .map((front) => front.displayName || front.path)
        .join('; ')}. Passe o id (orca worktree list --json).`
    }
  }
  return { error: `Nenhuma frente "${raw}". Veja as frentes com orca worktree list.` }
}

/** The tab a reference names (see front-reference.ts) and its worktree; null when none matches. */
export function findFrontByTab(
  fronts: readonly BoardFront[],
  terminals: readonly FrontTerminal[],
  ref: string
): { front: BoardFront; tabId: string } | { error: string } | null {
  // The panes of one split tab share its id.
  const tabs = new Map(
    terminals
      .filter((row) => row.tabId && tabMatchesReference(row.tabId, ref))
      .map((row) => [row.tabId!, row.worktreeId])
  )
  if (tabs.size === 0) {
    return null
  }
  if (tabs.size > 1) {
    return {
      error: `"${ref}" é o começo do id de ${tabs.size} abas; passe o id inteiro.`
    }
  }
  const [[tabId, worktreeId]] = tabs
  const front = fronts.find((item) => item.id === worktreeId)
  return front ? { front, tabId } : { error: `A aba "${ref}" não está numa frente aberta.` }
}

function isCurrentWord(ref: string): boolean {
  const word = ref.trim().toLowerCase()
  return word === '' || word === 'current' || word === 'atual'
}

/** Whether `--session <ref>` can only be a tab: long enough for its id and no worktree's name. */
export function sessionRefNeedsTerminals(fronts: readonly BoardFront[], ref: unknown): boolean {
  return (
    typeof ref === 'string' &&
    !isCurrentWord(ref) &&
    ref.trim().length >= TAB_REFERENCE_LENGTH &&
    'error' in findFront(fronts, ref)
  )
}

/**
 * `terminals` lets `--session` name a tab on a project's own folder and tells whether a tab front
 * is still open; read only when a route needs either.
 */
export function makeFrontDirectory(
  projects: () => readonly BoardProject[],
  fronts: readonly BoardFront[],
  terminals: readonly FrontTerminal[] = []
): BoardSessionDirectory {
  const open = fronts.filter((front) => !front.isArchived)
  const byId = (id: string): BoardFront | undefined => open.find((front) => front.id === id)
  // On a project's own folder the caller's tab is the front; another front's caller has none there.
  const owned = (front: BoardFront, scope: SessionScope, tabId?: string): SessionOwnerMatch => {
    if (!front.isMainWorktree) {
      return { owner: frontOwner(projects(), fronts, front) }
    }
    const tab = tabId || (scope.callerSessionId === front.id ? scope.callerTabId?.trim() : '')
    return tab
      ? { owner: frontOwner(projects(), fronts, front, undefined, tab) }
      : FOLDER_IS_NO_FRONT
  }
  return {
    resolveOwner(ref, scope) {
      if (!isCurrentWord(ref)) {
        const named = findFront(open, ref)
        if ('front' in named) {
          return owned(named.front, scope)
        }
        const tab = findFrontByTab(open, terminals, ref) ?? named
        return 'error' in tab ? tab : owned(tab.front, scope, tab.tabId)
      }
      const caller = scope.callerSessionId?.trim()
      if (!caller) {
        return { error: NO_SESSION_HERE }
      }
      const front = byId(caller)
      return front ? owned(front, scope) : { owner: orphanOwner(caller, scope.sessionCwd) }
    },
    isOpen: (tie) => {
      const front = byId(tie.id)
      if (!front?.isMainWorktree) {
        return front !== undefined
      }
      return Boolean(
        tie.tabId && terminals.some((row) => row.worktreeId === front.id && row.tabId === tie.tabId)
      )
    },
    cwdOf: (id) => byId(id)?.path ?? null
  }
}
