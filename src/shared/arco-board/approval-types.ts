// A front's agent asks for an ok before an outward action (a Teams message, an ADO comment, a
// merge): the exact text, where it goes and what it does. The answer returns to that pane.
import { isJsonRecord } from './json-record'

export type ArcoApprovalStatus =
  | 'pending'
  | 'approved'
  | 'edited'
  | 'copied'
  | 'refused'
  | 'withdrawn'

export type ArcoApprovalRequest = {
  id: string
  createdAt: number
  /** The pane that asked, so the answer reaches the same agent. */
  front: { worktreeId: string; paneKey: string | null }
  /** The board task the front works on, when it has one. */
  taskId: string | null
  taskTitle: string | null
  action: string
  destination: string
  text: string
  /** `--copy`: he may answer "copy" (the agent copies the text for him instead of sending it). */
  copyable: boolean
  /** `--html-file`: the formatted text (a Teams message), copied beside the plain one on "copy". */
  html: string | null
  status: ArcoApprovalStatus
  answeredAt: number | null
  /** Edited: the text as he left it. Refused: why, when he said. */
  answerText: string | null
}

export type ArcoApprovalDecision =
  | { id: string; decision: 'approve' }
  | { id: string; decision: 'edit'; text: string }
  /** Text: the edited one, when he copied from the editor. */
  | { id: string; decision: 'copy'; text?: string }
  | { id: string; decision: 'refuse'; note: string }
  /** The front that asked is gone: he drops the ask, copying its text first to send it by hand. */
  | { id: string; decision: 'discard'; copy: boolean }

export const APPROVAL_LIMITS = {
  action: 200,
  destination: 200,
  text: 20_000,
  html: 100_000,
  note: 2_000
} as const

function field(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() && value.length <= max ? value : null
}

/** The board page's answer, or null; the id is matched against the queue, never trusted further. */
export function parseApprovalDecision(value: unknown): ArcoApprovalDecision | null {
  if (!isJsonRecord(value) || typeof value.id !== 'string' || !value.id.trim()) {
    return null
  }
  const id = value.id.trim()
  if (value.decision === 'approve') {
    return { id, decision: 'approve' }
  }
  if (value.decision === 'edit') {
    const text = field(value.text, APPROVAL_LIMITS.text)
    return text ? { id, decision: 'edit', text } : null
  }
  if (value.decision === 'copy') {
    const text = value.text === undefined ? null : field(value.text, APPROVAL_LIMITS.text)
    return value.text === undefined || text
      ? { id, decision: 'copy', ...(text ? { text } : {}) }
      : null
  }
  if (value.decision === 'discard') {
    return { id, decision: 'discard', copy: value.copy === true }
  }
  if (value.decision === 'refuse') {
    const note = typeof value.note === 'string' ? value.note.trim() : ''
    return note.length <= APPROVAL_LIMITS.note ? { id, decision: 'refuse', note } : null
  }
  return null
}

/** What `orca todo ask` sends; a missing or oversized field is named in the refusal. */
export function parseApprovalAsk(
  params: Record<string, unknown>
):
  | { action: string; destination: string; text: string; copyable: boolean; html: string | null }
  | { error: string } {
  const action = field(params.action, APPROVAL_LIMITS.action)
  const destination = field(params.destination, APPROVAL_LIMITS.destination)
  const text = field(params.text, APPROVAL_LIMITS.text)
  if (!action) {
    return { error: `informe a acao com --action (ate ${APPROVAL_LIMITS.action} caracteres)` }
  }
  if (!destination) {
    return { error: `informe o destino com --to (ate ${APPROVAL_LIMITS.destination} caracteres)` }
  }
  if (!text) {
    return {
      error: `informe o texto exato com --text ou --text-file (ate ${APPROVAL_LIMITS.text} caracteres)`
    }
  }
  const copyable = params.copy === true
  const html = params.html === undefined ? null : field(params.html, APPROVAL_LIMITS.html)
  if (params.html !== undefined && !html) {
    return {
      error: `o HTML de --html-file esta vazio ou passa de ${APPROVAL_LIMITS.html} caracteres`
    }
  }
  if (html && !copyable) {
    return { error: '--html-file so vale com --copy: e o que vai para o clipboard dele' }
  }
  return { action: action.trim(), destination: destination.trim(), text, copyable, html }
}

// The card copied on his click; an edited text went plain, since the HTML was made for the original.
function copiedNote(request: ArcoApprovalRequest): string {
  if (request.answerText) {
    return 'Não envie: ele editou e copiou pelo card o texto puro, abaixo. Se ele tem formatação (link, tabela, negrito), copie de novo este texto com ela; senão não faça nada.'
  }
  return `Não envie: ele já copiou pelo card${request.html ? ', com a formatação' : ''}. Não copie de novo. O texto copiado:`
}

/** The mail the asking agent gets back: the decision, and the text to use word for word. */
export function approvalAnswerMessage(request: ArcoApprovalRequest): {
  subject: string
  body: string
} {
  const head = `Pedido ${request.id}`
  const where = `Ação: ${request.action}\nDestino: ${request.destination}`
  switch (request.status) {
    case 'approved':
      return {
        subject: `${head} aprovado: ${request.action}`,
        body: `${where}\n\nAprovado. Siga usando exatamente este texto:\n\n${request.text}`
      }
    case 'edited':
      return {
        subject: `${head} aprovado com edição: ${request.action}`,
        body: `${where}\n\nAprovado com o texto editado por ele. Use este no lugar do seu, exatamente como está:\n\n${request.answerText ?? request.text}`
      }
    case 'copied':
      return {
        subject: `${head} copiar: ${request.action}`,
        body: `${where}\n\n${copiedNote(request)}\n\n${request.answerText ?? request.text}`
      }
    case 'pending':
    case 'refused':
    case 'withdrawn':
      return {
        subject: `${head} recusado: ${request.action}`,
        body: `${where}\n\nRecusado: não faça a ação.${request.answerText ? `\nMotivo: ${request.answerText}` : ''}`
      }
  }
}
