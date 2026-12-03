// What a person copies to name a front in another one, and how the board and `orca front close`
// read it back. A front with its own worktree goes by the display name the sidebar shows. A tab on
// a project's own folder has no name of its own, so the start of its tab id stands in, the way a
// short git hash does: `orca terminal list --json` lists that id (`tabId`) on the tab's terminals.

export const TAB_REFERENCE_LENGTH = 8

export type FrontReferenceWorktree = {
  displayName?: string | null
  path: string
  isMainWorktree: boolean
}

function folderName(path: string): string {
  return path.split(/[\\/]/).findLast((part) => part.length > 0) ?? ''
}

/** The worktree's name, else the shown terminal tab's short id; null when neither names a front. */
export function frontReference(
  worktree: FrontReferenceWorktree,
  terminalTabId: string | null
): string | null {
  if (!worktree.isMainWorktree) {
    return worktree.displayName?.trim() || folderName(worktree.path) || null
  }
  return terminalTabId ? terminalTabId.slice(0, TAB_REFERENCE_LENGTH) : null
}

/** A tab id named whole, or by a start at least as long as the reference the app copies. */
export function tabMatchesReference(tabId: string | null | undefined, ref: string): boolean {
  const wanted = ref.trim().toLowerCase()
  if (!tabId || wanted.length < TAB_REFERENCE_LENGTH) {
    return false
  }
  return tabId.toLowerCase().startsWith(wanted)
}
