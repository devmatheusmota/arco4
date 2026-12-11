// Today's words: the sections' names and hints, the local date, and dates as he reads them.
import React from 'react'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { useTranslate } from '@/i18n/use-translate'
import {
  dateOfKey,
  FOLLOW_UP_BUSINESS_DAYS,
  localDateKey,
  type DateKey
} from '../../../../shared/arco-board/business-days'
import { UNPLANNED_STEPS, type ArcoTodayBucket } from './arco-board-today'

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

export function bucketLabel(t: ReturnType<typeof useTranslate>, bucket: ArcoTodayBucket): string {
  switch (bucket) {
    case 'now':
      return t('arcoBoard.bucket.now', 'Now')
    case 'working':
      return t('arcoBoard.bucket.working', 'Working')
    case 'ready':
      return t('arcoBoard.bucket.ready', 'Your steps')
    case 'chase':
      return t('arcoBoard.bucket.chase', 'Chase today')
    case 'later':
      return t('arcoBoard.bucket.later', 'Later')
    case 'parked':
      return t('arcoBoard.bucket.parked', 'Parked')
    case 'paused':
      return t('arcoBoard.bucket.paused', 'Paused')
  }
}

export function bucketHint(
  t: ReturnType<typeof useTranslate>,
  bucket: ArcoTodayBucket,
  planned: boolean
): string {
  switch (bucket) {
    case 'now':
      return t('arcoBoard.bucket.nowHint', 'due today or overdue')
    case 'working':
      return t('arcoBoard.bucket.workingHint', 'a front is open: where you are')
    case 'ready':
      return planned
        ? t('arcoBoard.bucket.readyPlannedHint', 'the day the morning set')
        : t('arcoBoard.bucket.readyHint', 'no plan for today: the first {{count}}, high first', {
            count: UNPLANNED_STEPS
          })
    case 'chase':
      return t(
        'arcoBoard.bucket.chaseHint',
        'an answer owed to you for {{days}} business days, or the chase date arrived',
        { days: FOLLOW_UP_BUSINESS_DAYS }
      )
    case 'later':
      return t('arcoBoard.bucket.laterHint', 'yours, outside today')
    case 'parked':
      return t(
        'arcoBoard.bucket.parkedHint',
        'none waits on you: each comes back when what holds it moves'
      )
    case 'paused':
      return t(
        'arcoBoard.bucket.pausedHint',
        'out of the day until you resume it or its return date'
      )
  }
}
