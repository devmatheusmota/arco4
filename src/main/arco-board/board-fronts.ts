// A front is an Orca worktree. The board reads them through the runtime before a route runs, so
// `--session current`, a live holder and the project a front belongs to answer synchronously.
import { TAB_REFERENCE_LENGTH, tabMatchesReference } from '../../shared/arco-board/front-reference'
import type { BoardProject, TodoSessionOwner } from '../../shared/arco-board/task-types'
import type { RuntimeWorktreeRecord } from '../../shared/worktree/catalog/runtime-worktree-contracts'
import { projectOwningCwd, sameCwd } from './board-project-resolution'
import { NO_SESSION_HERE, orphanOwner, type BoardSessionDirectory } from './board-session-directory'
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

export async function readBoardFronts(
  call: OrcaRuntimeCall = orcaRuntimeCall
): Promise<BoardFront[]> {
  const answer = await call<{ worktrees?: BoardFront[] }>('worktree.list', {
    limit: FRONT_LIST_LIMIT
  })
  return answer.worktrees ?? []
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

export function frontOwner(
  projects: readonly BoardProject[],
  fronts: readonly BoardFront[],
  front: BoardFront,
  agent?: string
): TodoSessionOwner {
  const project = boardProjectForFront(projects, fronts, front)
  return {
    id: front.id,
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

/** The front of the tab a reference names (see front-reference.ts); null when no tab matches. */
export function findFrontByTab(
  fronts: readonly BoardFront[],
  terminals: readonly FrontTerminal[],
  ref: string
): { front: BoardFront } | { error: string } | null {
  const ids = new Set(
    terminals.filter((row) => tabMatchesReference(row.tabId, ref)).map((row) => row.worktreeId)
  )
  if (ids.size === 0) {
    return null
  }
  if (ids.size > 1) {
    return {
      error: `"${ref}" é o começo do id de abas em ${ids.size} frentes; passe o id inteiro.`
    }
  }
  const [id] = ids
  const front = fronts.find((item) => item.id === id)
  return front ? { front } : { error: `A aba "${ref}" não está numa frente aberta.` }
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

/** `terminals` lets `--session` name a tab on a project's own folder; read only when asked for. */
export function makeFrontDirectory(
  projects: () => readonly BoardProject[],
  fronts: readonly BoardFront[],
  terminals: readonly FrontTerminal[] = []
): BoardSessionDirectory {
  const open = fronts.filter((front) => !front.isArchived)
  const byId = (id: string): BoardFront | undefined => open.find((front) => front.id === id)
  return {
    resolveOwner(ref, scope) {
      if (!isCurrentWord(ref)) {
        const named = findFront(open, ref)
        const found = 'front' in named ? named : (findFrontByTab(open, terminals, ref) ?? named)
        return 'error' in found ? found : { owner: frontOwner(projects(), fronts, found.front) }
      }
      const caller = scope.callerSessionId?.trim()
      if (!caller) {
        return { error: NO_SESSION_HERE }
      }
      const front = byId(caller)
      return front
        ? { owner: frontOwner(projects(), fronts, front) }
        : { owner: orphanOwner(caller, scope.sessionCwd) }
    },
    isOpen: (id) => byId(id) !== undefined,
    cwdOf: (id) => byId(id)?.path ?? null
  }
}
