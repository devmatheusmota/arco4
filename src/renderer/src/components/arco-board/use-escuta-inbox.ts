import React from 'react'
import type { EscutaInbox } from '../../../../shared/arco-board/escuta-items'

const EMPTY: EscutaInbox = { available: false, items: [] }

/** The escuta's open items, read when the board opens and whenever the window regains focus:
 *  the escuta extracts on its own clock, and a poll would run while nobody looks. */
export function useEscutaInbox(): { inbox: EscutaInbox; reload: () => void } {
  const [inbox, setInbox] = React.useState<EscutaInbox>(EMPTY)
  const reload = React.useCallback(() => {
    const api = window.api.arcoBoard
    if (!api?.getEscutaInbox) {
      return
    }
    void api.getEscutaInbox().then(setInbox, () => setInbox(EMPTY))
  }, [])
  React.useEffect(() => {
    reload()
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [reload])
  return { inbox, reload }
}
