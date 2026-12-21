import React from 'react'
import { ChevronDown, ChevronRight, CornerDownRight, TerminalSquare } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useWindowedCommandVirtualizer } from '@/lib/list-interaction/use-windowed-command-virtualizer'
import { useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { dateOfKey, type DateKey } from '../../../../shared/arco-board/business-days'
import { frontLabel } from '../../../../shared/arco-board/front-label'
import {
  arcoDisplayTitle,
  dayOf,
  daysBetween,
  type ArcoBoardRow,
  type ArcoBoardTaskRow,
  type ArcoTodayBucket
} from './arco-board-list-model'
import { AdoRefs, RowAction, type ArcoBoardRowActions } from './ArcoBoardTaskRowParts'
import {
  arcoKindLabel,
  arcoPriorityLabel,
  arcoRowKindLabel,
  arcoStageLabel
} from './arco-board-labels'
import { ArcoBoardStageDot } from './ArcoBoardStageDot'
import type { FrontTie } from '../../../../shared/arco-board/front-identity'

export type { ArcoBoardRowActions } from './ArcoBoardTaskRowParts'

const SECTION_HEIGHT = 44
const TASK_HEIGHT = 44
const INITIAL_RECT = { width: 800, height: 600 }
const NO_PADDING = { start: 0, end: 0 }
/** The board's reading column: wider than this, the eye loses the row between title and button. */
export const ARCO_BOARD_COLUMN = 'mx-auto w-full max-w-[1120px]'

const WEEKDAY = { weekday: 'long' } as const
const DAY_MONTH = { day: '2-digit', month: '2-digit' } as const

export const TONE_DOT: Record<ArcoTodayBucket, string> = {
  now: 'bg-jira-priority-high',
  working: 'bg-agent-working',
  ready: 'bg-foreground/80',
  chase: 'bg-callout-note',
  later: 'bg-muted-foreground/50',
  parked: 'bg-muted-foreground/50',
  paused: 'bg-muted-foreground/50'
}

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

/** What a parked row waits on, when that is not a person: another item, or an outside event. */
function useHeldLabel(row: ArcoBoardTaskRow): string | null {
  const t = useTranslate()
  if (row.bucket !== 'parked' || !row.wait || row.wait.on === 'answer') {
    return null
  }
  if (row.wait.on === 'event') {
    return row.wait.what
  }
  return t('arcoBoard.afterItem', 'after {{item}}', {
    item: row.waitItemTitle ? arcoDisplayTitle(row.waitItemTitle) : row.wait.ref
  })
}

/** Tags that only repeat the kind (`#review` on a review) say nothing the kind column does not. */
function shownTags(row: ArcoBoardTaskRow): string[] {
  const bucketWord = /^\s*\[([^\]]+)\]/.exec(row.todo.title)?.[1]?.trim().toLowerCase()
  const hidden = new Set([row.kind, arcoKindLabel(row.kind).toLowerCase(), bucketWord])
  return row.todo.tags.filter((tag) => !hidden.has(tag.toLowerCase())).slice(0, 2)
}

function TaskRowContent({
  row,
  showProject,
  showStage,
  sessionOpen,
  today,
  actions,
  current,
  onSelect
}: {
  row: ArcoBoardTaskRow
  showProject: boolean
  showStage: boolean
  sessionOpen: boolean
  today: DateKey
  actions: ArcoBoardRowActions
  current: boolean
  onSelect: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const dueLabel = useDueLabel()
  const { todo, kind, status, bucket } = row
  const mine = bucket === 'now' || bucket === 'working' || bucket === 'ready'
  const waiting = bucket === 'chase' || bucket === 'parked'
  const quiet = bucket === 'later' || bucket === 'parked' || bucket === 'paused' || todo.completed
  const days = daysBetween(dayOf(row.stageSince), today)
  const age =
    bucket === 'now' && row.followUpDue
      ? row.followUpDue < today
        ? t('arcoBoard.overdue', 'overdue')
        : t('arcoBoard.dueToday', 'due today')
      : bucket === 'parked' && todo.person && row.followUpDue
        ? t('arcoBoard.chaseOn', 'chase {{when}}', { when: dueLabel(row.followUpDue, today) })
        : bucket === 'paused' && row.followUpDue
          ? t('arcoBoard.backOn', 'back {{when}}', { when: dueLabel(row.followUpDue, today) })
          : days <= 0
            ? t('arcoBoard.when.today', 'today')
            : t('arcoBoard.daysAgo', '{{count}}d ago', { count: days })
  const held = useHeldLabel(row)
  const where =
    row.projectName ??
    (bucket === 'working' && todo.session
      ? t('arcoBoard.frontAt', 'front: {{name}}', { name: frontLabel(todo.session) })
      : null)
  return (
    <>
      <span className="w-16 shrink-0 truncate text-xs text-muted-foreground @2xl:w-20">
        {arcoRowKindLabel(kind, status)}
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
        {mine && todo.priority === 'high' ? (
          <span className="shrink-0 rounded-sm bg-jira-priority-high/15 px-1.5 py-px text-2xs font-medium text-jira-priority-high">
            {arcoPriorityLabel('high')}
          </span>
        ) : null}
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
          {todo.step || arcoDisplayTitle(todo.title)}
        </button>
        {todo.step ? (
          <span className="hidden min-w-0 truncate text-xs text-muted-foreground @2xl:inline">
            {arcoDisplayTitle(todo.title)}
          </span>
        ) : null}
        {sessionOpen && bucket !== 'working' ? (
          <TerminalSquare
            className="size-3.5 shrink-0 text-agent-working"
            aria-label={t('arcoBoard.sessionOpen', 'Session open')}
          />
        ) : null}
      </span>
      {showStage && status !== 'done' ? (
        <span className="hidden max-w-40 shrink-0 items-center gap-1.5 text-xs text-muted-foreground @2xl:flex">
          <ArcoBoardStageDot status={status} kind={kind} className="size-2" />
          <span className="truncate">{arcoStageLabel(status)}</span>
        </span>
      ) : null}
      {held ? (
        <span
          title={held}
          className="hidden max-w-44 shrink-0 truncate text-xs text-muted-foreground @xl:inline"
        >
          {held}
        </span>
      ) : todo.person ? (
        <span
          className={cn(
            'hidden max-w-36 shrink-0 truncate text-xs @xl:inline',
            bucket === 'chase' ? 'text-callout-note' : 'text-muted-foreground'
          )}
        >
          {waiting || todo.completed
            ? todo.person
            : t('arcoBoard.personFor', 'for {{person}}', { person: todo.person })}
        </span>
      ) : null}
      {showProject && where ? (
        <span className="hidden max-w-36 shrink-0 truncate text-xs text-muted-foreground @2xl:inline">
          {where}
        </span>
      ) : null}
      {shownTags(row).map((tag) => (
        <span key={tag} className="hidden shrink-0 text-xs text-muted-foreground @4xl:inline">
          #{tag}
        </span>
      ))}
      <AdoRefs row={row} />
      <span className="w-20 shrink-0 truncate text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums @3xl:w-32">
        {todo.completed ? '' : age}
      </span>
      <span className="flex w-28 shrink-0 justify-end">
        <RowAction row={row} actions={actions} sessionOpen={sessionOpen} />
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
  showStage,
  isSessionOpen,
  today,
  actions,
  emptyLabel,
  header
}: {
  rows: readonly ArcoBoardRow[]
  selectedId: string | null
  onSelect: (todoId: string) => void
  onToggleSection: (sectionKey: string) => void
  /** Project grouping already heads the project; the other views name it on each row. */
  showProject: boolean
  /** Project grouping names the stage on each row; Today and stage grouping head it. */
  showStage: boolean
  isSessionOpen: (front: FrontTie) => boolean
  today: DateKey
  actions: ArcoBoardRowActions
  emptyLabel: string
  /** Above the rows, in the same column (the Today counts). */
  header?: React.ReactNode
}): React.JSX.Element {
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
      {header ? <div className="px-(--rail-page-gutter) pt-4 pb-1">{header}</div> : null}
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
                      {row.tone ? (
                        <span
                          aria-hidden
                          className={cn('size-2 shrink-0 rounded-full', TONE_DOT[row.tone])}
                        />
                      ) : null}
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
            const owner = row.todo.session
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
                    showProject={showProject}
                    showStage={showStage}
                    sessionOpen={owner ? isSessionOpen(owner) : false}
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
