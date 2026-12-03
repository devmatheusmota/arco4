// The pane key Arco gives a terminal Orca lists. Orca also lists PTYs that outlived their pane (an
// orphaned shell after a restart) under `pty:<ptyId>` tab and leaf ids; those have no pane to show
// or address, and building a key from them throws, which took session_list and session_open down.
import {
  isTerminalLeafId,
  makePaneKey,
  type PaneKey
} from '../../../shared/workspace-layout/stable-pane-id'

/** The terminal's pane key, or null when Orca lists it without a mounted pane. */
export function terminalPaneKey(terminal: { tabId: string; leafId: string }): PaneKey | null {
  if (!terminal.tabId || terminal.tabId.includes(':') || !isTerminalLeafId(terminal.leafId)) {
    return null
  }
  return makePaneKey(terminal.tabId, terminal.leafId)
}
