import React from 'react'
import { SquareKanban } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { getSourceOptions } from '@/components/task-page/task-page-localized-options'
import { normalizeVisibleTaskProviders } from '../../../../shared/work-items/task-providers'

const SOURCE_BUTTON =
  'flex size-6 items-center justify-center rounded-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function ArcoBoardSourceButton({
  active,
  onOpen
}: {
  active: boolean
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = t('arcoBoard.sourceLabel', 'Arco board')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onOpen}
          aria-label={label}
          aria-pressed={active}
          data-task-source="arco"
          className={cn(
            SOURCE_BUTTON,
            active
              ? 'bg-muted text-foreground'
              : 'text-muted-foreground hover:bg-accent hover:text-foreground'
          )}
        >
          <SquareKanban className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/** The Tasks page's source switch with the board active; the other sources open Orca's lists. */
export function ArcoBoardSourceSwitch(): React.JSX.Element {
  const { openTaskPage } = appStoreActions
  const rawVisible = useAppStoreKey('settings', (settings) => settings?.visibleTaskProviders)
  const visible = React.useMemo(() => normalizeVisibleTaskProviders(rawVisible), [rawVisible])
  const sources = getSourceOptions().filter((source) => visible.includes(source.id))
  return (
    <div className="flex shrink-0 items-center rounded-md border border-border p-0.5">
      <ArcoBoardSourceButton active onOpen={() => undefined} />
      {sources.map((source) => (
        <Tooltip key={source.id}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() =>
                openTaskPage({ taskSource: source.id }, { recordTasksInteraction: false })
              }
              aria-label={source.label}
              aria-pressed={false}
              data-task-source={source.id}
              className={cn(
                SOURCE_BUTTON,
                'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              <source.Icon className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {source.label}
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}
