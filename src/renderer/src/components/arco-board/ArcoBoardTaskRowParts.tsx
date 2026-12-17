// The parts of a board row that act: its Azure DevOps links and the button of its Today section.
import React from 'react'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useTranslate } from '@/i18n/use-translate'
import { arcoAdoLinks } from './arco-board-ado-links'
import { arcoDisplayTitle, type ArcoBoardTaskRow } from './arco-board-list-model'

export type ArcoBoardRowActions = {
  /** Pode atacar: open a front (or ask how, without a project). */
  onStart: (row: ArcoBoardTaskRow) => void
  /** Tocando: go to the open front, or open one. */
  onFront: (row: ArcoBoardTaskRow) => void
  /** Cobrar hoje: write the chase or record it. */
  onChase: (row: ArcoBoardTaskRow) => void
  /** The task whose front is opening, so its button shows the wait. */
  busyId: string | null
}

export function AdoRefs({ row }: { row: ArcoBoardTaskRow }): React.JSX.Element | null {
  const t = useTranslate()
  const ado = row.todo.adoRef
  if (!ado) {
    return null
  }
  const links = new Map(arcoAdoLinks(ado).map((link) => [link.key, link.url]))
  const refs: { key: string; label: string; hint: string; url: string | null }[] = []
  if (ado.workItemId > 0) {
    refs.push({
      key: `wi:${ado.workItemId}`,
      label: `#${ado.workItemId}`,
      hint: t('arcoBoard.refCard', 'Card {{id}} · open in Azure DevOps', { id: ado.workItemId }),
      url: links.get(`wi:${ado.workItemId}`) ?? null
    })
  }
  for (const pr of ado.prs ?? []) {
    refs.push({
      key: `pr:${pr.id}`,
      label: `!${pr.id}`,
      hint: pr.repository
        ? t('arcoBoard.refPr', 'PR {{id}} · {{repository}} · open in Azure DevOps', {
            id: pr.id,
            repository: pr.repository
          })
        : t('arcoBoard.refPrNoRepo', 'PR {{id}} · no repository on the task, no link', {
            id: pr.id
          }),
      url: links.get(`pr:${pr.id}`) ?? null
    })
  }
  return (
    <>
      {refs.map((ref) =>
        ref.url ? (
          <button
            key={ref.key}
            type="button"
            title={ref.hint}
            aria-label={ref.hint}
            onClick={(event) => {
              event.stopPropagation()
              if (ref.url) {
                openAppHttpLink(ref.url, { event })
              }
            }}
            className="shrink-0 rounded-sm px-1 font-mono text-xs text-foreground/85 underline decoration-muted-foreground/60 underline-offset-[3px] hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ref.label}
          </button>
        ) : (
          <span
            key={ref.key}
            title={ref.hint}
            className="shrink-0 px-1 font-mono text-xs text-muted-foreground"
          >
            {ref.label}
          </span>
        )
      )}
    </>
  )
}

export function RowAction({
  row,
  actions,
  sessionOpen
}: {
  row: ArcoBoardTaskRow
  actions: ArcoBoardRowActions
  /** The task's front is open, so the Working button goes there instead of offering a new one. */
  sessionOpen: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const title = arcoDisplayTitle(row.todo.title)
  const stop = (run: () => void) => (event: React.MouseEvent) => {
    event.stopPropagation()
    run()
  }
  if (row.bucket === 'ready' || row.bucket === 'now' || row.bucket === 'later') {
    const busy = actions.busyId === row.todo.id
    return (
      <Button
        size="toolbar"
        className="w-28"
        disabled={busy}
        aria-label={t('arcoBoard.startTask', 'Start {{title}}', { title })}
        onClick={stop(() => actions.onStart(row))}
      >
        {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
        {t('arcoBoard.start', 'Start')}
      </Button>
    )
  }
  if (row.bucket === 'working') {
    return (
      <Button
        size="toolbar"
        variant="outline"
        className="w-28"
        aria-label={
          sessionOpen
            ? t('arcoBoard.goToFrontOf', 'Go to the front of {{title}}', { title })
            : t('arcoBoard.openFrontOf', 'Open the front of {{title}}', { title })
        }
        onClick={stop(() => actions.onFront(row))}
      >
        {sessionOpen
          ? t('arcoBoard.goToFront', 'Go to front')
          : t('arcoBoard.openFront', 'Open a front')}
      </Button>
    )
  }
  if (row.bucket === 'chase') {
    return (
      <Button
        size="toolbar"
        variant="outline"
        className="w-28"
        aria-label={t('arcoBoard.chaseTask', 'Chase {{title}}', { title })}
        onClick={stop(() => actions.onChase(row))}
      >
        {t('arcoBoard.chase', 'Chase')}
      </Button>
    )
  }
  return null
}
