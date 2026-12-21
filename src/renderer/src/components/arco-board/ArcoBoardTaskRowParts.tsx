// The parts of a board row that act: its Azure DevOps links and its one button.
import React from 'react'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useTranslate } from '@/i18n/use-translate'
import { arcoAdoLinks } from './arco-board-ado-links'
import { arcoTaskSubject, type ArcoBoardTaskRow } from './arco-board-list-model'

export type ArcoBoardRowActions = {
  /** Open a front for the task (or ask how, without a project). */
  onStart: (row: ArcoBoardTaskRow) => void
  /** Go to the task's open front. */
  onGo: (row: ArcoBoardTaskRow) => void
  /** Write the chase or record it. */
  onChase: (row: ArcoBoardTaskRow) => void
  /** The task whose front is opening, so its button shows the wait. */
  busyId: string | null
}

/** More links than this squeeze the subject out of the row; the detail lists them all. */
const SHOWN_REFS = 2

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
  const rest = refs.slice(SHOWN_REFS)
  return (
    // Beside the open detail the row is too narrow for links, and the detail lists them.
    <span className="hidden shrink-0 items-center gap-3 @3xl:flex">
      {refs.slice(0, SHOWN_REFS).map((ref) =>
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
      {rest.length > 0 ? (
        <span
          title={rest.map((ref) => ref.label).join(' ')}
          className="shrink-0 text-xs text-muted-foreground tabular-nums"
        >
          +{rest.length}
        </span>
      ) : null}
    </span>
  )
}

export function RowAction({
  row,
  actions
}: {
  row: ArcoBoardTaskRow
  actions: ArcoBoardRowActions
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!row.button) {
    return null
  }
  const title = arcoTaskSubject(row.todo)
  const busy = actions.busyId === row.todo.id
  const { label, name, run } = {
    go: {
      label: t('arcoBoard.goToFront', 'Go to front'),
      name: t('arcoBoard.goToFrontOf', 'Go to the front of {{title}}', { title }),
      run: actions.onGo
    },
    resume: {
      label: t('arcoBoard.resume', 'Resume'),
      name: t('arcoBoard.resumeTask', 'Resume {{title}}', { title }),
      run: actions.onStart
    },
    start: {
      label: t('arcoBoard.start', 'Start'),
      name: t('arcoBoard.startTask', 'Start {{title}}', { title }),
      run: actions.onStart
    },
    chase: {
      label: t('arcoBoard.chase', 'Chase'),
      name: t('arcoBoard.chaseTask', 'Chase {{title}}', { title }),
      run: actions.onChase
    }
  }[row.button]
  return (
    <Button
      size="toolbar"
      variant="outline"
      className="w-28"
      disabled={busy}
      aria-label={name}
      onClick={(event) => {
        event.stopPropagation()
        run(row)
      }}
    >
      {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
      {label}
    </Button>
  )
}
