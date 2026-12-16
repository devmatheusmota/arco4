import React from 'react'
import { Check, ClipboardCopy, PencilLine, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  ArcoApprovalDecision,
  ArcoApprovalRequest
} from '../../../../shared/arco-board/approval-types'
import { ArcoApprovalOrigin, useApprovalFrontGone } from './ArcoApprovalOrigin'

type Mode = 'view' | 'edit' | 'refuse'

async function answer(decision: ArcoApprovalDecision, failed: string): Promise<boolean> {
  const api = window.api.arcoBoard
  const result = api ? await api.answerApproval(decision).catch(() => null) : null
  if (!result?.ok) {
    toast.error(result && !result.ok ? result.message : failed)
    return false
  }
  if (result.message) {
    toast.warning(result.message)
  }
  return true
}

/** One ok request: what the agent wants to do, where, and the exact text, with his three answers. */
export function ArcoApprovalCard({
  request,
  compact = false
}: {
  request: ArcoApprovalRequest
  /** In the front's sidebar: narrower, without the task line. */
  compact?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const [mode, setMode] = React.useState<Mode>('view')
  const [draft, setDraft] = React.useState(request.text)
  const [note, setNote] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const gone = useApprovalFrontGone(request.front)
  const failed = t('arcoBoard.approvalAnswerFailed', 'The answer did not go through.')
  const send = async (decision: ArcoApprovalDecision) => {
    setBusy(true)
    const done = await answer(decision, failed)
    setBusy(false)
    if (!done) {
      setMode('view')
    } else if (decision.decision === 'copy' || (decision.decision === 'discard' && decision.copy)) {
      toast.success(t('arcoBoard.approvalCopied', 'Copied to the clipboard.'))
    }
  }
  const canConfirm = !busy && (mode !== 'edit' || draft.trim() !== '')
  const confirm = () => {
    if (!canConfirm) {
      return
    }
    void send(
      mode === 'edit'
        ? { id: request.id, decision: 'edit', text: draft }
        : { id: request.id, decision: 'refuse', note }
    )
  }
  // Enter confirms and Shift+Enter breaks the line, as in a chat box.
  const confirmOnEnter = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey) {
      return
    }
    event.preventDefault()
    if (!event.repeat) {
      confirm()
    }
  }
  return (
    <article
      data-arco-approval={request.id}
      className="flex min-w-0 flex-col gap-2 rounded-md border border-border bg-card p-3"
    >
      <header className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{request.action}</span>
        <span className="truncate text-xs text-muted-foreground">
          {t('arcoBoard.approvalTo', 'To {{destination}}', { destination: request.destination })}
        </span>
        {compact ? null : <ArcoApprovalOrigin front={request.front} />}
        {!compact && request.taskTitle ? (
          <span className="truncate text-2xs text-muted-foreground">{request.taskTitle}</span>
        ) : null}
      </header>
      {gone ? (
        <p className="text-xs text-status-warning-text">
          {t(
            'arcoBoard.approvalFrontGone',
            'The session that asked is closed, so nobody will send this. Copy it to send by hand, or discard it.'
          )}
        </p>
      ) : null}
      {mode === 'edit' ? (
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={confirmOnEnter}
          variant="code"
          className="min-h-28"
          aria-label={t('arcoBoard.approvalEditLabel', 'Text to send')}
          autoFocus
        />
      ) : (
        <pre
          className={cn(
            'scrollbar-sleek max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-sm bg-muted/40 p-2 font-mono text-xs text-foreground',
            compact && 'max-h-32'
          )}
        >
          {request.text}
        </pre>
      )}
      {mode === 'refuse' ? (
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onKeyDown={confirmOnEnter}
          className="max-h-28 min-h-9 resize-none [field-sizing:content]"
          rows={1}
          placeholder={t('arcoBoard.approvalRefuseNote', 'Why (optional)')}
          aria-label={t('arcoBoard.approvalRefuseNote', 'Why (optional)')}
          autoFocus
        />
      ) : null}
      <footer className="flex flex-wrap items-center gap-1.5">
        {gone ? (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void send({ id: request.id, decision: 'discard', copy: true })}
            >
              <ClipboardCopy className="size-3.5" />
              {t('arcoBoard.approvalCopy', 'Copy')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void send({ id: request.id, decision: 'discard', copy: false })}
            >
              <Trash2 className="size-3.5" />
              {t('arcoBoard.approvalDiscard', 'Discard')}
            </Button>
          </>
        ) : mode === 'view' ? (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void send({ id: request.id, decision: 'approve' })}
            >
              <Check className="size-3.5" />
              {t('arcoBoard.approvalApprove', 'Approve')}
            </Button>
            {request.copyable ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void send({ id: request.id, decision: 'copy' })}
              >
                <ClipboardCopy className="size-3.5" />
                {t('arcoBoard.approvalCopy', 'Copy')}
              </Button>
            ) : null}
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => setMode('edit')}>
              <PencilLine className="size-3.5" />
              {t('arcoBoard.approvalEdit', 'Edit')}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode('refuse')}>
              <X className="size-3.5" />
              {t('arcoBoard.approvalRefuse', 'Refuse')}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant={mode === 'refuse' ? 'destructive' : 'default'}
              disabled={!canConfirm}
              onClick={confirm}
            >
              {mode === 'edit'
                ? t('arcoBoard.approvalApproveEdited', 'Approve edited text')
                : t('arcoBoard.approvalRefuseConfirm', 'Refuse')}
            </Button>
            {mode === 'edit' && request.copyable ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || !draft.trim()}
                onClick={() => void send({ id: request.id, decision: 'copy', text: draft })}
              >
                <ClipboardCopy className="size-3.5" />
                {t('arcoBoard.approvalCopyEdited', 'Copy edited text')}
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode('view')}>
              {t('arcoBoard.approvalCancel', 'Cancel')}
            </Button>
          </>
        )}
      </footer>
    </article>
  )
}

/** "Needs you": every ok request the fronts' agents wait on, oldest first. */
export function ArcoApprovalQueue({
  requests
}: {
  requests: readonly ArcoApprovalRequest[]
}): React.JSX.Element | null {
  const t = useTranslate()
  if (requests.length === 0) {
    return null
  }
  return (
    <section
      aria-label={t('arcoBoard.approvalQueue', 'Needs you')}
      className="flex shrink-0 flex-col gap-2 border-b border-border px-4 py-3"
    >
      <h2 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
        {t('arcoBoard.approvalQueueCount', 'Needs you: {{count}}', { count: requests.length })}
      </h2>
      <div className="grid min-w-0 gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        {requests.map((request) => (
          <ArcoApprovalCard key={request.id} request={request} />
        ))}
      </div>
    </section>
  )
}
