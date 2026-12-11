import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { ARCO_TODAY_BUCKETS, type ArcoTodayBucket } from './arco-board-today'
import { bucketLabel } from './arco-board-today-labels'
import { ARCO_BOARD_COLUMN, TONE_DOT } from './ArcoBoardTaskList'

/** How many open tasks each Today section holds, above the list. */
export function ArcoBoardTodaySummary({
  summary
}: {
  summary: Record<ArcoTodayBucket, number>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className={cn(ARCO_BOARD_COLUMN, 'flex flex-wrap gap-2')}>
      {ARCO_TODAY_BUCKETS.filter((bucket) => bucket !== 'now' || summary.now > 0).map((bucket) => (
        <span
          key={bucket}
          className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground"
        >
          <span aria-hidden className={cn('size-2 rounded-full', TONE_DOT[bucket])} />
          {bucketLabel(t, bucket)}
          <span className="font-semibold text-foreground tabular-nums">{summary[bucket]}</span>
        </span>
      ))}
    </div>
  )
}
