// Today's words: the sections' names and hints, the local date, and dates as he reads them.
import React from 'react'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { useTranslate } from '@/i18n/use-translate'
import { dateOfKey, localDateKey, type DateKey } from '../../../../shared/arco-board/business-days'
import type { ArcoDaySection } from './arco-board-today'

const DAY_MONTH = { day: '2-digit', month: '2-digit' } as const

export function dayMonth(day: DateKey): string {
  return uiDateTimeFormat(DAY_MONTH).format(dateOfKey(day))
}

/** The local date, re-read while the window shows, so a page left open crosses midnight. */
export function useToday(): DateKey {
  const [today, setToday] = React.useState(() => localDateKey(new Date()))
  React.useEffect(
    () =>
      installWindowVisibilityInterval({
        run: () => setToday(localDateKey(new Date())),
        intervalMs: 60_000,
        slowWhileUnfocused: true
      }),
    []
  )
  return today
}

export function sectionLabel(t: ReturnType<typeof useTranslate>, section: ArcoDaySection): string {
  switch (section) {
    case 'yours':
      return t('arcoBoard.section.yours', 'Your move')
    case 'waiting':
      return t('arcoBoard.section.waiting', 'Waiting')
    case 'aside':
      return t('arcoBoard.section.aside', 'Set aside')
  }
}

export function sectionHint(t: ReturnType<typeof useTranslate>, section: ArcoDaySection): string {
  switch (section) {
    case 'yours':
      return t('arcoBoard.section.yoursHint', 'what you can move today')
    case 'waiting':
      return t(
        'arcoBoard.section.waitingHint',
        'someone else’s move: each comes back when it is yours'
      )
    case 'aside':
      return t('arcoBoard.section.asideHint', 'paused, or yours for another day')
  }
}
