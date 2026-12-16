import { AlertCircle, LoaderCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { RailPageNotice } from '@/components/rail-page/RailPage'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { useTranslate } from '@/i18n/use-translate'
import type { ArcoBoardSyncState } from '../../../../shared/arco-board/board-sync-state'

const HOUR_MINUTE = { hour: '2-digit', minute: '2-digit' } as const

function clock(ms: number | null): string | null {
  return ms === null || !Number.isFinite(ms)
    ? null
    : uiDateTimeFormat(HOUR_MINUTE).format(new Date(ms))
}

/** The header's Sync: one run of his board sync, disabled while one runs. */
export function ArcoBoardSyncButton({
  state,
  onStart
}: {
  state: ArcoBoardSyncState
  onStart: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (state.status === 'unavailable') {
    return null
  }
  const running = state.status === 'running'
  const since = running ? clock(state.startedAt) : null
  const last = running ? null : clock(state.lastRunAt)
  const hint = running
    ? since
      ? t('arcoBoard.syncRunningSince', 'Sync running since {{time}}', { time: since })
      : t('arcoBoard.syncRunningHint', 'Sync running')
    : last
      ? t('arcoBoard.syncLast', 'Runs the board sync once · last run at {{time}}', { time: last })
      : t('arcoBoard.syncHint', 'Runs the board sync once')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="toolbar"
          onClick={onStart}
          disabled={running}
          aria-busy={running || undefined}
          className="disabled:pointer-events-auto disabled:cursor-wait"
          data-arco-board-sync=""
        >
          {running ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
          {running ? t('arcoBoard.syncRunning', 'Syncing') : t('arcoBoard.sync', 'Sync')}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {hint}
      </TooltipContent>
    </Tooltip>
  )
}

/** The last run failed: its last log line, until the next run. */
export function ArcoBoardSyncFailure({
  state,
  onRetry
}: {
  state: ArcoBoardSyncState
  onRetry: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (state.status !== 'failed') {
    return null
  }
  const at = clock(state.lastRunAt)
  return (
    <RailPageNotice>
      <div role="alert" className="flex items-center gap-2 text-xs text-muted-foreground">
        <AlertCircle className="size-3.5 flex-none text-destructive" />
        <span className="min-w-0 truncate" title={state.error}>
          {at
            ? t('arcoBoard.syncFailedAt', 'The {{time}} sync failed: {{error}}', {
                time: at,
                error: state.error
              })
            : t('arcoBoard.syncFailed', 'The sync failed: {{error}}', { error: state.error })}
        </span>
        <Button variant="link" size="inlineText" onClick={onRetry}>
          {t('arcoBoard.retry', 'Try again')}
        </Button>
      </div>
    </RailPageNotice>
  )
}
