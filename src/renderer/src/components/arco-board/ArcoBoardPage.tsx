import React from 'react'
import { AlertCircle, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RailPage, RailPageBody, RailPageNotice } from '@/components/rail-page/RailPage'
import { RailPageHeader } from '@/components/rail-page/RailPageHeader'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { RailPageToolbar, RailPageViews } from '@/components/rail-page/RailPageToolbar'
import { useTranslate } from '@/i18n/use-translate'
import { revealTerminalPane } from '@/lib/workspace/activation/reveal-terminal-pane'
import { useAppStore } from '@/store/index'
import { TODO_KINDS } from '../../../../shared/arco-board/task-kinds'
import type { TodoKind } from '../../../../shared/arco-board/task-types'
import {
  buildArcoBoardRows,
  DEFAULT_ARCO_BOARD_FILTERS,
  type ArcoBoardFilters,
  type ArcoBoardGrouping
} from './arco-board-list-model'
import { arcoKindLabel, arcoStageLabel } from './arco-board-labels'
import { arcoSessionTarget } from './arco-board-session-target'
import { ArcoBoardChoice } from './ArcoBoardChoice'
import { ArcoBoardSourceSwitch } from './ArcoBoardSourceSwitch'
import { ArcoBoardTaskDetail } from './ArcoBoardTaskDetail'
import { ArcoBoardTaskList } from './ArcoBoardTaskList'
import { useArcoBoardSnapshot } from './use-arco-board-snapshot'

const ALL = 'all'
const NO_PROJECT = 'none'

// Filters and selection outlive the page, so leaving for a session and coming back keeps the place.
let remembered: { filters: ArcoBoardFilters; selectedId: string | null; collapsed: string[] } = {
  filters: DEFAULT_ARCO_BOARD_FILTERS,
  selectedId: null,
  collapsed: []
}

export default function ArcoBoardPage(): React.JSX.Element {
  const t = useTranslate()
  const closeTaskPage = useAppStore((s) => s.closeTaskPage)
  const tabsByWorktree = useAppStore((s) => s.tabsByWorktree)
  const { snapshot, error, reload } = useArcoBoardSnapshot()
  const [filters, setFilters] = React.useState(remembered.filters)
  const [selectedId, setSelectedId] = React.useState(remembered.selectedId)
  const [collapsed, setCollapsed] = React.useState(() => new Set(remembered.collapsed))
  const searchRef = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    remembered = { filters, selectedId, collapsed: [...collapsed] }
  }, [filters, selectedId, collapsed])

  const projects = snapshot?.projects ?? []
  const listed = React.useMemo(
    () =>
      buildArcoBoardRows(snapshot?.todos ?? [], snapshot?.projects ?? [], filters, collapsed, {
        noProject: t('arcoBoard.noProject', 'No project'),
        done: t('arcoBoard.doneSection', 'Done'),
        stage: (kind, status, withKind) =>
          withKind ? `${arcoKindLabel(kind)} · ${arcoStageLabel(status)}` : arcoStageLabel(status)
      }),
    [snapshot, filters, collapsed, t]
  )
  const selected = snapshot?.todos.find((todo) => todo.id === selectedId) ?? null
  const isSessionOpen = React.useCallback(
    (paneKey: string) => arcoSessionTarget(tabsByWorktree, paneKey) !== null,
    [tabsByWorktree]
  )
  const focusSession = (paneKey: string): void => {
    const target = arcoSessionTarget(tabsByWorktree, paneKey)
    if (target) {
      revealTerminalPane(target)
    }
  }
  const setFilter = <K extends keyof ArcoBoardFilters>(key: K, value: ArcoBoardFilters[K]): void =>
    setFilters((current) => ({ ...current, [key]: value }))
  const toggleSection = (key: string): void =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  const searchLabel = t('arcoBoard.search', 'Search tasks')

  return (
    <RailPage
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) {
          return
        }
        event.preventDefault()
        if (selected) {
          setSelectedId(null)
        } else {
          closeTaskPage()
        }
      }}
      data-arco-board-page=""
    >
      <RailPageHeader
        title={t('worktreeJumpPalette.tasksHeader', 'Tasks')}
        count={listed.matched}
        close={{
          label: t('auto.components.TaskPage.1a06219d5c', 'Close tasks'),
          tooltip: t('auto.components.TaskPage.4826fd1ad8', 'Close · Esc'),
          onClose: closeTaskPage
        }}
        scope={<ArcoBoardSourceSwitch />}
      />
      <RailPageToolbar
        start={
          <RailPageViews<ArcoBoardGrouping>
            label={t('arcoBoard.grouping', 'Group tasks')}
            value={filters.grouping}
            onValueChange={(grouping) => setFilter('grouping', grouping)}
            items={[
              { value: 'project', label: t('arcoBoard.byProject', 'By project') },
              { value: 'stage', label: t('arcoBoard.byStage', 'By stage') }
            ]}
          />
        }
        end={
          <>
            <ArcoBoardChoice<string>
              value={filters.project}
              label={t('arcoBoard.field.project', 'Project')}
              options={[
                { value: ALL, label: t('arcoBoard.allProjects', 'All projects') },
                { value: NO_PROJECT, label: t('arcoBoard.noProject', 'No project') },
                ...projects
                  .filter((project) => !project.archived)
                  .map((project) => ({ value: project.id, label: project.name }))
              ]}
              onChange={(project) => setFilter('project', project)}
              className="max-w-44"
            />
            <ArcoBoardChoice<TodoKind | typeof ALL>
              value={filters.kind}
              label={t('arcoBoard.field.kind', 'Kind')}
              options={[
                { value: ALL, label: t('arcoBoard.allKinds', 'All kinds') },
                ...TODO_KINDS.map((kind) => ({ value: kind, label: arcoKindLabel(kind) }))
              ]}
              onChange={(kind) => setFilter('kind', kind)}
              className="max-w-36"
            />
            <Button
              variant="outline"
              size="toolbar"
              aria-pressed={filters.showDone}
              onClick={() => setFilter('showDone', !filters.showDone)}
              className={filters.showDone ? 'bg-accent' : undefined}
            >
              {filters.showDone
                ? t('arcoBoard.hideDone', 'Hide done')
                : t('arcoBoard.showDone', 'Show done ({{count}})', { count: listed.hiddenDone })}
            </Button>
            <RailPageSearch inputRef={searchRef} hasValue={filters.query !== ''}>
              <div className="relative w-full">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={searchRef}
                  value={filters.query}
                  onChange={(event) => setFilter('query', event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && filters.query) {
                      event.preventDefault()
                      setFilter('query', '')
                    }
                  }}
                  placeholder={searchLabel}
                  aria-label={searchLabel}
                  density="compact"
                  surface="background"
                  inset="leadingIcon"
                  adornment={filters.query === '' ? 'shortcut' : 'none'}
                />
              </div>
            </RailPageSearch>
          </>
        }
      />
      {error ? (
        <RailPageNotice>
          <div role="alert" className="flex items-center gap-2 text-xs text-muted-foreground">
            <AlertCircle className="size-3.5 flex-none" />
            <span className="min-w-0 truncate">{error}</span>
            <Button variant="link" size="inlineText" onClick={reload}>
              {t('arcoBoard.retry', 'Try again')}
            </Button>
          </div>
        </RailPageNotice>
      ) : null}
      <RailPageBody className="flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {snapshot ? (
            <ArcoBoardTaskList
              rows={listed.rows}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onToggleSection={toggleSection}
              showProject={filters.grouping === 'stage'}
              isSessionOpen={isSessionOpen}
              emptyLabel={
                filters.query
                  ? t('arcoBoard.emptySearch', 'No task matches “{{query}}”.', {
                      query: filters.query
                    })
                  : t('arcoBoard.empty', 'No open tasks here.')
              }
            />
          ) : null}
        </div>
        {selected ? (
          <ArcoBoardTaskDetail
            key={selected.id}
            todo={selected}
            projects={projects}
            sessionOpen={selected.session ? isSessionOpen(selected.session.id) : false}
            onFocusSession={() => selected.session && focusSession(selected.session.id)}
            onClose={() => setSelectedId(null)}
          />
        ) : null}
      </RailPageBody>
    </RailPage>
  )
}
