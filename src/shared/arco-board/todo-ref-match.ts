import type { TodoItem } from './task-types'

export type TodoMatch = {
  todo: TodoItem | null
  /** Filled when the reference fits more than one task, so the caller can list them. */
  ambiguous: TodoItem[]
}

/** Full id, then an id prefix of 3+ characters, then a unique piece of the title (case-insensitive). */
export function findTodoByRef(items: readonly TodoItem[], rawRef: string): TodoMatch {
  const ref = rawRef.trim().toLowerCase()
  if (!ref) {
    return { todo: null, ambiguous: [] }
  }
  const exact = items.find((item) => item.id.toLowerCase() === ref)
  if (exact) {
    return { todo: exact, ambiguous: [] }
  }
  const byPrefix =
    ref.length >= 3 ? items.filter((item) => item.id.toLowerCase().startsWith(ref)) : []
  if (byPrefix.length === 1) {
    return { todo: byPrefix[0], ambiguous: [] }
  }
  if (byPrefix.length > 1) {
    return { todo: null, ambiguous: byPrefix }
  }
  const byTitle = items.filter((item) => item.title.toLowerCase().includes(ref))
  if (byTitle.length === 1) {
    return { todo: byTitle[0], ambiguous: [] }
  }
  return { todo: null, ambiguous: byTitle }
}

const PANE_REF_PREFIX = 'pa-'

/** `pa-3576`, `PA-3576`, ` 3576 ` (4+ digits) -> `pa-3576`; anything else -> null. */
export function normalizePaneRef(input: string | null | undefined): string | null {
  if (typeof input !== 'string') {
    return null
  }
  const compact = input.replace(/\s+/g, '').toLowerCase()
  const digits = compact.startsWith(PANE_REF_PREFIX)
    ? compact.slice(PANE_REF_PREFIX.length)
    : compact
  return /^\d{4,}$/.test(digits) ? `${PANE_REF_PREFIX}${digits}` : null
}
