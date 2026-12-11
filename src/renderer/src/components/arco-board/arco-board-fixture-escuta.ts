// What the board's fixtures show in the escuta box: made-up items, never real ones.
import type { EscutaItem } from '../../../../shared/arco-board/escuta-items'

export const escutaItems: EscutaItem[] = [
  {
    id: '2026-12-04-3',
    day: '2026-12-04',
    kind: 'me_pediram',
    text: 'Revisar o PR do relatório de assiduidade antes da daily',
    who: 'Lucca',
    time: '10:12',
    due: '2026-12-08',
    evidence: null
  },
  {
    id: '2026-12-04-5',
    day: '2026-12-04',
    kind: 'prometi',
    text: 'Mandar para a Bel o print do leitor por empresa',
    who: 'Bel',
    time: '15:40',
    due: null,
    evidence: null
  },
  {
    id: '2026-12-05-1',
    day: '2026-12-05',
    kind: 'decisao',
    text: 'Migration do leitor sai junto com a release de terça',
    who: null,
    time: '09:30',
    due: null,
    evidence: null
  }
]
