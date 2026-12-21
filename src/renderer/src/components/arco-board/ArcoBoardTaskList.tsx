import React from 'react'
import { ChevronDown, ChevronRight, CornerDownRight } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useWindowedCommandVirtualizer } from '@/lib/list-interaction/use-windowed-command-virtualizer'
import { useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { dateOfKey, type DateKey } from '../../../../shared/arco-board/business-days'
import { frontLabel } from '../../../../shared/arco-board/front-label'
import {
  arcoTaskSubject,
  dayOf,
  daysBetween,
  type ArcoBoardRow,
  type ArcoBoardTaskRow
} from './arco-board-list-model'
import { AdoRefs, RowAction, type ArcoBoardRowActions } from './ArcoBoardTaskRowParts'
import { arcoMoveLabels } from './arco-board-labels'
import { SECTION_OF_BUCKET } from './arco-board-today'

export type { ArcoBoardRowActions } from './ArcoBoardTaskRowParts'

const SECTION_HEIGHT = 44
const TASK_HEIGHT = 56
const INITIAL_RECT = { width: 800, height: 600 }
const NO_PADDING = { start: 0, end: 0 }
/** The board's reading column: wider than this, the eye loses the row between title and button. */
export const ARCO_BOARD_COLUMN = 'mx-auto w-full max-w-[1120px]'

const WEEKDAY = { weekday: 'long' } as const
const DAY_MONTH = { day: '2-digit', month: '2-digit' } as const

function useDueLabel(): (due: DateKey, today: DateKey) => string {
  const t = useTranslate()
  return (due, today) => {
    const ahead = daysBetween(today, due)
    if (ahead <= 0) {
      return t('arcoBoard.when.today', 'today')
    }
    if (ahead === 1) {
      return t('arcoBoard.when.tomorrow', 'tomorrow')
    }
    const date = dateOfKey(due)
    return ahead <= 6
      ? uiDateTimeFormat(WEEKDAY).format(date)
      : uiDateTimeFormat(DAY_MONTH).format(date)
  }
}

/** Under the subject: where it lives, who or what holds it, and the next step as it was written. */
function useDetailLine(row: ArcoBoardTaskRow, showProject: boolean): string {
  const t = useTranslate()
  const { todo, bucket, wait } = row
  const where =
    row.projectName ??
    (row.button === 'go' && todo.session
      ? t('arcoBoard.frontAt', 'front: {{name}}', { name: frontLabel(todo.session) })
      : null)
  const mine = bucket === 'now' || bucket === 'working' || bucket === 'ready' || bucket === 'later'
  const held =
    bucket !== 'parked' || !wait || wait.on === 'answer'
      ? null
      : wait.on === 'event'
        ? wait.what
        : t('arcoBoard.afterItem', 'after {{item}}', { item: row.waitItemTitle ?? wait.ref })
  const person =
    todo.person && mine
      ? t('arcoBoard.personFor', 'for {{person}}', { person: todo.person })
      : todo.person
  return [showProject ? where : null, held ?? person, todo.step].filter(Boolean).join(' · ')
}

function useWhen(row: ArcoBoardTaskRow, today: DateKey): { text: string; pressing: boolean } {
  const t = useTranslate()
  const dueLabel = useDueLabel()
  const { todo, bucket, followUpDue } = row
  const calm = (text: string) => ({ text, pressing: false })
  if (todo.completed) {
    return calm('')
  }
  if (bucket === 'now' && followUpDue) {
    const text =
      followUpDue < today ? t('arcoBoard.overdue', 'overdue') : t('arcoBoard.dueToday', 'due today')
    return { text, pressing: true }
  }
  if (bucket === 'parked' && todo.person && followUpDue) {
    return calm(t('arcoBoard.chaseOn', 'chase {{when}}', { when: dueLabel(followUpDue, today) }))
  }
  if (bucket === 'paused' && followUpDue) {
    return calm(t('arcoBoard.backOn', 'back {{when}}', { when: dueLabel(followUpDue, today) }))
  }
  const days = daysBetween(dayOf(row.stageSince), today)
  return calm(
    days <= 0
      ? t('arcoBoard.when.today', 'today')
      : t('arcoBoard.daysAgo', '{{count}}d ago', { count: days })
  )
}

function TaskRowContent({
  row,
  moveLabel,
  showProject,
  today,
  actions,
  current,
  onSelect
}: {
  row: ArcoBoardTaskRow
  moveLabel: string
  showProject: boolean
  today: DateKey
  actions: ArcoBoardRowActions
  current: boolean
  onSelect: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { todo, bucket } = row
  const quiet = !bucket || SECTION_OF_BUCKET[bucket] !== 'yours'
  const detail = useDetailLine(row, showProject)
  const when = useWhen(row, today)
  return (
    <>
      <span
        className={cn(
          'w-28 shrink-0 truncate text-xs @2xl:w-32',
          quiet ? 'text-muted-foreground' : 'font-medium text-foreground'
        )}
      >
        {moveLabel}
      </span>
      <span className="flex min-w-24 flex-1 items-center gap-2">
        {row.motherTitle ? (
          <CornerDownRight
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-label={t('arcoBoard.childOf', 'Child of {{title}}', { title: row.motherTitle })}
          >
            <title>
              {t('arcoBoard.childOf', 'Child of {{title}}', { title: row.motherTitle })}
            </title>
          </CornerDownRight>
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              title={todo.title}
              aria-current={current ? 'true' : undefined}
              onClick={(event) => {
                event.stopPropagation()
                onSelect()
              }}
              className={cn(
                'min-w-0 truncate rounded-sm text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                todo.completed && 'line-through',
                quiet ? 'text-muted-foreground' : 'text-foreground'
              )}
            >
              {arcoTaskSubject(todo)}
            </button>
            {!quiet && todo.priority === 'high' ? (
              <span className="shrink-0 rounded-sm bg-jira-priority-high/15 px-1.5 py-px text-2xs font-medium text-jira-priority-high">
                {t('arcoBoard.priority.high', 'High')}
              </span>
            ) : null}
          </span>
          {detail ? (
            <span title={detail} className="truncate text-xs text-muted-foreground">
              {detail}
            </span>
          ) : null}
        </span>
      </span>
      <AdoRefs row={row} />
      <span
        className={cn(
          'w-24 shrink-0 truncate text-right text-xs whitespace-nowrap tabular-nums @3xl:w-28',
          when.pressing ? 'text-jira-priority-high' : 'text-muted-foreground'
        )}
      >
        {when.text}
      </span>
      <span className="flex w-28 shrink-0 justify-end">
        <RowAction row={row} actions={actions} />
      </span>
    </>
  )
}

export function ArcoBoardTaskList({
  rows,
  selectedId,
  onSelect,
  onToggleSection,
  showProject,
  today,
  actions,
  emptyLabel
}: {
  rows: readonly ArcoBoardRow[]
  selectedId: string | null
  onSelect: (todoId: string) => void
  onToggleSection: (sectionKey: string) => void
  /** Project grouping already heads the project; the other views name it on each row. */
  showProject: boolean
  today: DateKey
  actions: ArcoBoardRowActions
  emptyLabel: string
}): React.JSX.Element {
  const t = useTranslate()
  const moveLabels = React.useMemo(() => arcoMoveLabels(t), [t])
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const itemKeys = React.useMemo(() => rows.map((row) => row.key), [rows])
  const selectedIndex = rows.findIndex((row) => row.type === 'task' && row.todo.id === selectedId)
  const virtualizer = useWindowedCommandVirtualizer({
    itemKeys,
    scrollElement: () => scrollRef.current,
    estimateSize: (index) => (rows[index]?.type === 'section' ? SECTION_HEIGHT : TASK_HEIGHT),
    activeIndex: selectedIndex,
    overscan: 12,
    initialRect: INITIAL_RECT,
    padding: NO_PADDING
  })
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      {rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
          {emptyLabel}
        </div>
      ) : null}
      <div
        ref={scrollRef}
        role="list"
        className={cn(
          'scrollbar-sleek min-h-0 flex-1 overflow-y-auto',
          rows.length === 0 && 'hidden'
        )}
        data-arco-board-list=""
      >
        <div className="relative w-full pb-8" style={{ height: virtualizer.totalSize }}>
          {virtualizer.virtualItems.map((item) => {
            const row = rows[item.index]
            if (!row) {
              return null
            }
            const style: React.CSSProperties = {
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: item.size,
              transform: `translateY(${item.start}px)`
            }
            if (row.type === 'section') {
              const Chevron = row.collapsed ? ChevronRight : ChevronDown
              return (
                <div key={item.key} style={style} className="px-(--rail-page-gutter)">
                  <button
                    type="button"
                    onClick={() => onToggleSection(row.key)}
                    aria-expanded={!row.collapsed}
                    className={cn(
                      ARCO_BOARD_COLUMN,
                      'group/section flex h-full items-end gap-2.5 px-1 pb-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Chevron className="size-3.5 shrink-0 text-muted-foreground group-hover/section:text-foreground" />
                      <span className="truncate text-sm font-semibold text-foreground">
                        {row.label}
                      </span>
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {row.count}
                      </span>
                      {row.hint ? (
                        <span className="hidden truncate text-xs text-muted-foreground @xl:inline">
                          {row.hint}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </div>
              )
            }
            const current = row.todo.id === selectedId
            return (
              <div key={item.key} style={style} className="px-(--rail-page-gutter)">
                <div
                  role="listitem"
                  onClick={() => onSelect(row.todo.id)}
                  data-current={current ? 'true' : undefined}
                  className={cn(
                    ARCO_BOARD_COLUMN,
                    'flex h-full min-w-0 cursor-default items-center gap-2 overflow-hidden border-x border-border px-3 transition-colors hover:bg-accent @2xl:gap-3',
                    row.first ? 'rounded-t-lg border-t' : 'border-t border-t-border/50',
                    row.last && 'rounded-b-lg border-b',
                    current && 'bg-accent'
                  )}
                >
                  <TaskRowContent
                    row={row}
                    moveLabel={moveLabels[row.move]}
                    showProject={showProject}
                    today={today}
                    actions={actions}
                    current={current}
                    onSelect={() => onSelect(row.todo.id)}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
