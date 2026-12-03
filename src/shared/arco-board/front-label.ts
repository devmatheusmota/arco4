import { isJsonRecord } from './json-record'

/**
 * How a person tells a task's front apart: its name, else its folder. Front ids are Orca worktree
 * ids (`<repoId>::<path>`), whose first characters are the same for every front of a project.
 */
export function frontLabel(session: unknown): string {
  if (!isJsonRecord(session) || typeof session.id !== 'string' || !session.id) {
    return ''
  }
  if (typeof session.name === 'string' && session.name.trim()) {
    return session.name.trim()
  }
  const path = session.id.includes('::') ? session.id.slice(session.id.indexOf('::') + 2) : ''
  const folder = path.split(/[\\/]/).findLast((part) => part.length > 0)
  return folder ?? session.id.slice(0, 8)
}
