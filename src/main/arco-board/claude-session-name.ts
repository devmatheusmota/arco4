// The name a front's Claude answers to in ListAgents/SendMessage. Claude derives one from the folder
// plus a suffix that changes on every start; the front's own name lets other fronts find it again.
import { statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { TAB_REFERENCE_LENGTH } from '../../shared/arco-board/front-reference'

/** The worktree's name; on a project's own folder, where the front is the tab, plus its reference. */
export function claudeSessionName(env: Record<string, string>, cwd: string | undefined): string {
  const worktreeId = env.ORCA_WORKTREE_ID ?? ''
  const folder = worktreeId.includes('::')
    ? worktreeId.slice(worktreeId.indexOf('::') + 2)
    : (cwd ?? '')
  const name = sessionSlug(basename(folder))
  if (!name) {
    return ''
  }
  const tab = env.ORCA_TAB_ID?.slice(0, TAB_REFERENCE_LENGTH)
  return tab && !isLinkedWorktree(folder) ? `${name}-${sessionSlug(tab)}` : name
}

/** A linked git worktree has a `.git` file; a project's own folder (or a plain folder) does not. */
function isLinkedWorktree(folder: string): boolean {
  try {
    return statSync(join(folder, '.git')).isFile()
  } catch {
    return false
  }
}

function sessionSlug(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
