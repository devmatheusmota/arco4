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
import type { ArcoTodayBucket } from './arco-board-today'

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
    case 'working':
      return t('arcoBoard.bucket.working', 'Working')
    case 'ready':
      return t('arcoBoard.bucket.ready', 'Ready to tackle')
    case 'chase':
      return t('arcoBoard.bucket.chase', 'Chase today')
    case 'waiting':
      return t('arcoBoard.bucket.waiting', 'Waiting')
    case 'paused':
      return t('arcoBoard.bucket.paused', 'Paused')
  }
}

export function bucketHint(t: ReturnType<typeof useTranslate>, bucket: ArcoTodayBucket): string {
  switch (bucket) {
    case 'working':
      return t('arcoBoard.bucket.workingHint', 'a front is open: where you are')
    case 'ready':
      return t('arcoBoard.bucket.readyHint', 'only depends on you · high first, then the oldest')
    case 'chase':
      return t(
        'arcoBoard.bucket.chaseHint',
        '{{days}} business days waiting, or the chase date arrived',
        { days: FOLLOW_UP_BUSINESS_DAYS }
      )
    case 'waiting':
      return t('arcoBoard.bucket.waitingHint', 'with someone, still on time')
    case 'paused':
      return t(
        'arcoBoard.bucket.pausedHint',
        'out of the day until you resume it or its return date'
      )
  }
}
