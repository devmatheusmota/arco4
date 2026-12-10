import React from 'react'
import { Check, ChevronDown, ChevronRight, ListPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  EscutaInbox,
  EscutaItem,
  EscutaItemAction,
  EscutaItemKind
} from '../../../../shared/arco-board/escuta-items'

function kindLabel(kind: EscutaItemKind, t: ReturnType<typeof useTranslate>): string {
  switch (kind) {
    case 'me_pediram':
      return t('arcoBoard.escutaAskedOfMe', 'Asked of me')
    case 'prometi':
      return t('arcoBoard.escutaPromised', 'I promised')
    case 'eu_pedi':
      return t('arcoBoard.escutaIAsked', 'I asked')
    case 'decisao':
      return t('arcoBoard.escutaDecision', 'Decision')
    case 'info':
      return t('arcoBoard.escutaInfo', 'Note')
  }
}

const shortDay = (day: string) => day.slice(5).split('-').toReversed().join('/')

function EscutaRow({
  item,
  onAct
}: {
  item: EscutaItem
  onAct: (item: EscutaItem, action: EscutaItemAction) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = React.useState(false)
  const act = async (action: EscutaItemAction) => {
    setBusy(true)
    await onAct(item, action)
    setBusy(false)
  }
  return (
    <li
      data-escuta-item={item.id}
      className="flex min-w-0 items-center gap-2 py-1 text-[13px]"
      title={item.evidence ?? undefined}
    >
      <span className="w-24 shrink-0 text-2xs text-muted-foreground">
        {kindLabel(item.kind, t)}
      </span>
      {item.who ? <span className="shrink-0 font-medium text-foreground">{item.who}</span> : null}
      <span className="min-w-0 flex-1 truncate text-foreground">{item.text}</span>
      <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
        {item.due
          ? t('arcoBoard.escutaDue', 'due {{day}}', { day: shortDay(item.due) })
          : shortDay(item.day)}
      </span>
      <Button variant="outline" size="xs" disabled={busy} onClick={() => void act('task')}>
        <ListPlus className="size-3" />
        {t('arcoBoard.escutaToTask', 'Make a task')}
      </Button>
      <Button variant="outline" size="xs" disabled={busy} onClick={() => void act('done')}>
        <Check className="size-3" />
        {t('arcoBoard.escutaDone', 'Done')}
      </Button>
      <Button
        variant="ghost"
        size="xs"
        disabled={busy}
        onClick={() => void act('discard')}
        aria-label={t('arcoBoard.escutaDiscard', 'Discard')}
      >
        <X className="size-3" />
        {t('arcoBoard.escutaDiscard', 'Discard')}
      </Button>
    </li>
  )
}

/** The escuta's open items above the list: each becomes a task, is marked done or is discarded,
 *  through the escuta's own commands. Hidden where the escuta is not installed or has nothing open. */
export function ArcoEscutaInbox({
  inbox,
  onChanged,
  onTaskCreated
}: {
  inbox: EscutaInbox
  onChanged: () => void
  onTaskCreated: (todoId: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = React.useState(true)
  if (!inbox.available || (inbox.items.length === 0 && !inbox.error)) {
    return null
  }
  const act = async (item: EscutaItem, action: EscutaItemAction) => {
    const api = window.api.arcoBoard
    const result = api ? await api.actOnEscutaItem(item.id, action).catch(() => null) : null
    if (!result?.ok) {
      toast.error(
        result && !result.ok
          ? result.message
          : t('arcoBoard.escutaFailed', 'The escuta did not answer.')
      )
    } else if (result.todoId) {
      onTaskCreated(result.todoId)
    }
    onChanged()
  }
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <section
      aria-label={t('arcoBoard.escutaInbox', 'From escuta')}
      className="flex shrink-0 flex-col gap-1 border-b border-border px-4 py-2"
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex items-center gap-1 self-start rounded text-2xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Chevron className="size-3" />
        {t('arcoBoard.escutaInboxCount', 'From escuta: {{count}}', { count: inbox.items.length })}
      </button>
      {open && inbox.error ? (
        <p role="alert" className="text-xs text-muted-foreground">
          {inbox.error}
        </p>
      ) : null}
      {open && inbox.items.length > 0 ? (
        <ul className="scrollbar-sleek max-h-40 overflow-y-auto">
          {inbox.items.map((item) => (
            <EscutaRow key={item.id} item={item} onAct={act} />
          ))}
        </ul>
      ) : null}
    </section>
  )
}
