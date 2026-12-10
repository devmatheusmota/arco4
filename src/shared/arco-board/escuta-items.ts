// The escuta's open items (`escuta itens --json`): what was asked of him, what he promised, what he
// asked others, a decision or a note to remember. The board turns one into a task, marks it done or
// discards it.
import { isJsonRecord } from './json-record'

export const ESCUTA_ITEM_KINDS = ['me_pediram', 'prometi', 'eu_pedi', 'decisao', 'info'] as const
export type EscutaItemKind = (typeof ESCUTA_ITEM_KINDS)[number]

export type EscutaItem = {
  id: string
  day: string
  kind: EscutaItemKind
  text: string
  who: string | null
  time: string | null
  due: string | null
  evidence: string | null
}

/** `available: false`: no escuta on this machine, so the board shows no box. */
export type EscutaInbox = { available: boolean; items: EscutaItem[]; error?: string }

export type EscutaItemAction = 'task' | 'done' | 'discard'

export const isEscutaItemAction = (raw: unknown): raw is EscutaItemAction =>
  raw === 'task' || raw === 'done' || raw === 'discard'

export type EscutaItemActionResult = { ok: true; todoId?: string } | { ok: false; message: string }

const ID = /^[\w.-]{1,40}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

function text(raw: unknown, max: number): string | null {
  return typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, max) : null
}

export function isEscutaItemId(raw: unknown): raw is string {
  return typeof raw === 'string' && ID.test(raw)
}

export function parseEscutaItems(raw: unknown): EscutaItem[] {
  if (!Array.isArray(raw)) {
    return []
  }
  return raw.filter(isJsonRecord).flatMap((entry) => {
    const kind = ESCUTA_ITEM_KINDS.find((value) => value === entry.tipo)
    const body = text(entry.texto, 500)
    const day = typeof entry.dia === 'string' && DAY.test(entry.dia) ? entry.dia : null
    if (!isEscutaItemId(entry.id) || !kind || !body || !day || entry.status !== 'aberto') {
      return []
    }
    return [
      {
        id: entry.id,
        day,
        kind,
        text: body,
        who: text(entry.quem, 80),
        time: text(entry.hora, 8),
        due: typeof entry.prazo === 'string' && DAY.test(entry.prazo) ? entry.prazo : null,
        evidence: text(entry.evidencia, 200)
      }
    ]
  })
}

const KIND_NOTE: Record<EscutaItemKind, string> = {
  me_pediram: 'me pediram',
  prometi: 'prometi',
  eu_pedi: 'eu pedi',
  decisao: 'decisão',
  info: 'info'
}

/** `[TASK] <assunto>` (~/.claude/arco-title-convention.md): subject lower-cased at the start. */
export function escutaTaskTitle(item: EscutaItem): string {
  const subject = item.text.replace(/\s+/g, ' ').replace(/[.;:]+$/, '')
  const lowered = subject.charAt(0).toLocaleLowerCase('pt-BR') + subject.slice(1)
  const title = `[TASK] ${lowered}`
  return title.length > 120 ? `${title.slice(0, 119)}…` : title
}

/** The item's id as a whole token in a note, however the note was written (app, skill, by hand). */
export function notesMentionEscutaItem(notes: string | undefined, itemId: string): boolean {
  const id = itemId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return Boolean(notes) && new RegExp(`(^|[^\\w-])${id}($|[^\\w-])`).test(notes ?? '')
}

export function escutaTaskNotes(item: EscutaItem): string {
  const when = [item.day.split('-').toReversed().join('/'), item.time].filter(Boolean).join(' ')
  return [
    `Da escuta (${KIND_NOTE[item.kind]}${item.who ? `, ${item.who}` : ''}, ${when}): ${item.text}`,
    item.evidence ? `\n> ${item.evidence}` : '',
    item.due ? `\nPrazo: ${item.due.split('-').toReversed().join('/')}` : '',
    `\nItem da escuta: ${item.id}`
  ].join('')
}
