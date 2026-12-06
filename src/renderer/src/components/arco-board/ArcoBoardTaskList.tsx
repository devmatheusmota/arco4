import React from 'react'
import {
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  StickyNote,
  TerminalSquare
} from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useWindowedCommandVirtualizer } from '@/lib/list-interaction/use-windowed-command-virtualizer'
import { useTranslate } from '@/i18n/use-translate'
import type { ArcoBoardRow, ArcoBoardTaskRow } from './arco-board-list-model'
import { arcoKindLabel, arcoStageLabel } from './arco-board-labels'
import { ArcoBoardStageDot } from './ArcoBoardStageDot'
import type { FrontTie } from '../../../../shared/arco-board/front-identity'

const SECTION_HEIGHT = 32
const TASK_HEIGHT = 36
const INITIAL_RECT = { width: 800, height: 600 }
const NO_PADDING = { start: 0, end: 0 }

function TaskRowContent({
  row,
  showProject,
  sessionOpen
}: {
  row: ArcoBoardTaskRow
  showProject: boolean
  sessionOpen: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { todo, kind, status } = row
  const ado = todo.adoRef
  return (
    <>
      <span
        aria-hidden
        className={cn(
          'absolute top-1.5 bottom-1.5 left-1 w-0.5 rounded-full',
          todo.priority === 'high' && 'bg-jira-priority-high',
          todo.priority === 'normal' && 'bg-border'
        )}
      />
      {row.motherTitle ? (
        <CornerDownRight
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-label={t('arcoBoard.childOf', 'Child of {{title}}', { title: row.motherTitle })}
        >
          <title>{t('arcoBoard.childOf', 'Child of {{title}}', { title: row.motherTitle })}</title>
        </CornerDownRight>
      ) : null}
      <span
        className={cn(
          'min-w-0 flex-1 truncate text-[13px]',
          todo.completed ? 'text-muted-foreground line-through' : 'text-foreground'
        )}
      >
        {todo.title}
      </span>
      {sessionOpen ? (
        <TerminalSquare
          className="size-3.5 shrink-0 text-agent-working"
          aria-label={t('arcoBoard.sessionOpen', 'Session open')}
        />
      ) : null}
      {todo.notes ? (
        <StickyNote
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-label={t('arcoBoard.hasNotes', 'Has notes')}
        />
      ) : null}
      {todo.tags.slice(0, 3).map((tag) => (
        <span key={tag} className="shrink-0 text-2xs text-muted-foreground">
          #{tag}
        </span>
      ))}
      {ado && ado.workItemId > 0 ? (
        <span className="shrink-0 font-mono text-2xs text-muted-foreground">#{ado.workItemId}</span>
      ) : null}
      {(ado?.prs ?? []).slice(0, 2).map((pr) => (
        <span key={pr.id} className="shrink-0 font-mono text-2xs text-muted-foreground">
          !{pr.id}
        </span>
      ))}
      {showProject && row.projectName ? (
        <span className="max-w-32 shrink-0 truncate text-2xs text-muted-foreground">
          {row.projectName}
        </span>
      ) : null}
      {kind !== 'general' && !showProject ? (
        <span className="shrink-0 text-2xs text-muted-foreground">{arcoKindLabel(kind)}</span>
      ) : null}
      {status !== 'done' ? (
        <span className="flex w-36 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          <ArcoBoardStageDot status={status} kind={kind} />
          <span className="truncate">{arcoStageLabel(status)}</span>
        </span>
      ) : null}
    </>
  )
}

export function ArcoBoardTaskList({
  rows,
  selectedId,
  onSelect,
  onToggleSection,
  showProject,
  isSessionOpen,
  emptyLabel
}: {
  rows: readonly ArcoBoardRow[]
  selectedId: string | null
  onSelect: (todoId: string) => void
  onToggleSection: (sectionKey: string) => void
  /** Stage grouping names the project on each row; project grouping already heads it. */
  showProject: boolean
  isSessionOpen: (front: FrontTie) => boolean
  emptyLabel: string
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
  if (rows.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    )
  }
  return (
    <div
      ref={scrollRef}
      role="list"
      className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto"
      data-arco-board-list=""
    >
      <div className="relative w-full" style={{ height: virtualizer.totalSize }}>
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
              <button
                key={item.key}
                type="button"
                style={style}
                onClick={() => onToggleSection(row.key)}
                aria-expanded={!row.collapsed}
                className="flex items-center gap-1.5 px-(--rail-page-gutter) pt-2 text-left text-2xs font-semibold tracking-wider text-muted-foreground uppercase hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <Chevron className="size-3.5 shrink-0" />
                <span className="truncate">{row.label}</span>
                <span className="font-medium tabular-nums">{row.count}</span>
              </button>
            )
          }
          const owner = row.todo.session
          return (
            <button
              key={item.key}
              type="button"
              role="listitem"
              style={style}
              onClick={() => onSelect(row.todo.id)}
              data-current={row.todo.id === selectedId ? 'true' : undefined}
              aria-current={row.todo.id === selectedId ? 'true' : undefined}
              className={cn(
                'relative flex items-center gap-2.5 px-(--rail-page-gutter) text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                row.todo.id === selectedId && 'bg-accent'
              )}
            >
              <TaskRowContent
                row={row}
                showProject={showProject}
                sessionOpen={owner ? isSessionOpen(owner) : false}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
