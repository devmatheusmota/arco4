import type { TodoSessionOwner } from './task-types'

export type FrontTie = Pick<TodoSessionOwner, 'id' | 'tabId'>

/** The same worktree, and on a project's own folder the same tab. */
export function sameFront(a: FrontTie | null | undefined, b: FrontTie | null | undefined): boolean {
  return Boolean(a && b && a.id === b.id && (a.tabId ?? null) === (b.tabId ?? null))
}
