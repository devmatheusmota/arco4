// The panes as the board sees them: its session directory (current, pa-N, live holders) over the
// view the latest arco route read, and which board project an Orca pane or project belongs to.
import type { ArcoBoard } from '../../arco-board/arco-board'
import { projectOwningCwd, sameCwd } from '../../arco-board/board-project-resolution'
import {
  detachedSessionDirectory,
  orphanOwner,
  type BoardSessionDirectory
} from '../../arco-board/board-session-directory'
import type { BoardProject, TodoSessionOwner } from '../../../shared/arco-board/task-types'
import { lastArcoView } from '../sessions/arco-orca-snapshot'
import { matchPane } from '../sessions/arco-session-match'
import type { ArcoPane, ArcoView } from '../sessions/arco-session-types'

/** The board project for an Orca project: the one mapped to its repo, else the one at its root. */
export function boardProjectForOrca(
  board: ArcoBoard,
  view: ArcoView,
  orcaProjectId: string | null
): BoardProject | null {
  if (!orcaProjectId) {
    return null
  }
  const worktrees = view.worktrees.filter((worktree) => worktree.projectId === orcaProjectId)
  const repoIds = new Set(worktrees.map((worktree) => worktree.repoId))
  const roots = worktrees.filter((worktree) => worktree.isMainWorktree).map((main) => main.path)
  const projects = board.store.projects
  return (
    projects.find((project) => project.orcaRepoId && repoIds.has(project.orcaRepoId)) ??
    projects.find((project) =>
      roots.some((root) => project.defaultCwd && sameCwd(project.defaultCwd, root))
    ) ??
    null
  )
}

export function boardProjectForPane(
  board: ArcoBoard,
  view: ArcoView,
  pane: ArcoPane
): BoardProject | null {
  return (
    boardProjectForOrca(board, view, pane.front.projectId) ??
    projectOwningCwd(board.store.projects, pane.row.cwd)
  )
}

function paneById(id: string): ArcoPane | null {
  return lastArcoView()?.panes.find((pane) => pane.row.id === id) ?? null
}

export function makeArcoBoardSessionDirectory(board: ArcoBoard): BoardSessionDirectory {
  const ownerOf = (view: ArcoView, pane: ArcoPane): TodoSessionOwner => {
    const project = boardProjectForPane(board, view, pane)
    return {
      id: pane.row.id,
      ...(project ? { projectId: project.id } : {}),
      agent: pane.row.agent,
      ...(pane.row.name ? { name: pane.row.name } : {}),
      ...(pane.row.cwd ? { cwd: pane.row.cwd } : {}),
      linkedAt: Date.now()
    }
  }
  return {
    resolveOwner(ref, scope) {
      const view = lastArcoView()
      if (!view) {
        return detachedSessionDirectory.resolveOwner(ref, scope)
      }
      const match = matchPane(view, ref.trim() || 'current', {
        sessionId: scope.callerSessionId,
        cwd: scope.sessionCwd ?? null
      })
      if ('error' in match) {
        return match
      }
      if ('orphanId' in match) {
        return { owner: orphanOwner(match.orphanId, scope.sessionCwd) }
      }
      return { owner: ownerOf(view, match.pane) }
    },
    isOpen: (id) => paneById(id) !== null,
    cwdOf: (id) => paneById(id)?.row.cwd || null,
    hasPaneRef: (ref) => Boolean(lastArcoView()?.panes.some((pane) => pane.row.ref === ref))
  }
}
