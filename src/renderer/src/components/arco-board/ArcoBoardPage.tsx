import React from 'react'
import { AlertCircle, CircleCheckBig, Play, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RailPage, RailPageBody, RailPageNotice } from '@/components/rail-page/RailPage'
import { RailPageHeader } from '@/components/rail-page/RailPageHeader'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { RailPageToolbar, RailPageViews } from '@/components/rail-page/RailPageToolbar'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { TODO_KINDS } from '../../../../shared/arco-board/task-kinds'
import type { FrontTie } from '../../../../shared/arco-board/front-identity'
import type { TodoKind } from '../../../../shared/arco-board/task-types'
import {
  buildArcoBoardRows,
  DEFAULT_ARCO_BOARD_FILTERS,
  type ArcoBoardFilters,
  type ArcoBoardGrouping
} from './arco-board-list-model'
import {
  ArcoBoardAreaSwitch,
  filtersOnSide,
  projectFilterOptions,
  savedArcoBoardArea
} from './ArcoBoardAreaSwitch'
import { ArcoBoardChaseDialog } from './ArcoBoardChaseDialog'
import { arcoKindLabel, arcoStageLabel } from './arco-board-labels'
import { isFrontOpen, openFrontIdsKey } from './arco-board-session-target'
import { bucketHint, bucketLabel, dayMonth, useToday } from './arco-board-today-labels'
import { ArcoApprovalQueue } from './ArcoApprovalQueue'
import { ArcoEscutaInbox } from './ArcoEscutaInbox'
import { useEscutaInbox } from './use-escuta-inbox'
import { ArcoBoardChoice } from './ArcoBoardChoice'
import { ArcoBoardCreateDialog, type ArcoBoardNewTask } from './ArcoBoardCreateDialog'
import { ArcoBoardOpenFrontDialog } from './ArcoBoardOpenFrontDialog'
import { ArcoBoardSourceSwitch } from './ArcoBoardSourceSwitch'
import { ArcoBoardTaskDetail, type ArcoBoardTaskEdit } from './ArcoBoardTaskDetail'
import { ArcoBoardTaskList } from './ArcoBoardTaskList'
import { ArcoBoardTodaySummary } from './ArcoBoardTodaySummary'
import { goToFront, useArcoBoardTodayActions } from './use-arco-board-today-actions'
import { useArcoBoardSnapshot } from './use-arco-board-snapshot'

const ALL = 'all'
const NO_PROJECT = 'none'

function createdTodoId(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('todo' in data)) {
    return null
  }
  const todo = data.todo
  return typeof todo === 'object' && todo !== null && 'id' in todo && typeof todo.id === 'string'
    ? todo.id
    : null
}

// Filters and selection outlive the page, so leaving for a session and coming back keeps the place.
let remembered: { filters: ArcoBoardFilters; selectedId: string | null; toggled: string[] } = {
  filters: { ...DEFAULT_ARCO_BOARD_FILTERS, area: savedArcoBoardArea() },
  selectedId: null,
  toggled: []
}

export default function ArcoBoardPage(): React.JSX.Element {
  const t = useTranslate()
  const closeTaskPage = useAppStore((s) => s.closeTaskPage)
  const frontIdsKey = useAppStore((s) =>
    openFrontIdsKey(selectWorktreesByRepo(s), s.tabsByWorktree)
  )
  const pageData = useAppStore((s) => s.taskPageData)
  const { snapshot, error, reload, runRoute } = useArcoBoardSnapshot()
  const escuta = useEscutaInbox()
  const [filters, setFilters] = React.useState(remembered.filters)
  const [selectedId, setSelectedId] = React.useState(remembered.selectedId)
  // A front's card opens the page on its task; every open asks again, the same task included.
  React.useEffect(() => {
    if (pageData.arcoBoardTaskId) {
      setSelectedId(pageData.arcoBoardTaskId)
    }
  }, [pageData])
  const [toggled, setToggled] = React.useState(() => new Set(remembered.toggled))
  const [creating, setCreating] = React.useState(false)
  const today = useToday()
  const [createRound, setCreateRound] = React.useState(0)
  const searchRef = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    remembered = { filters, selectedId, toggled: [...toggled] }
  }, [filters, selectedId, toggled])

  const projects = snapshot?.projects ?? []
  const isSessionOpen = React.useCallback(
    (front: FrontTie) => isFrontOpen(frontIdsKey, front),
    [frontIdsKey]
  )
  const listed = React.useMemo(() => {
    const completed = new Map((snapshot?.todos ?? []).map((todo) => [todo.id, todo.completed]))
    return buildArcoBoardRows(
      snapshot?.todos ?? [],
      snapshot?.projects ?? [],
      filters,
      toggled,
      {
        noProject: t('arcoBoard.noProject', 'No project'),
        noProjectHint: t('arcoBoard.noProjectHint', 'what lives in no repository'),
        done: t('arcoBoard.doneSection', 'Done'),
        stage: (kind, status, withKind) =>
          withKind ? `${arcoKindLabel(kind)} · ${arcoStageLabel(status)}` : arcoStageLabel(status),
        bucket: (bucket) => bucketLabel(t, bucket),
        bucketHint: (bucket, planned) => bucketHint(t, bucket, planned)
      },
      {
        stageSince: snapshot?.stageSince ?? {},
        today,
        frontOpen: (todo) => Boolean(todo.session && isSessionOpen(todo.session)),
        itemDone: (ref) => completed.get(ref) ?? true
      }
    )
  }, [snapshot, filters, toggled, t, today, isSessionOpen])
  const selected = snapshot?.todos.find((todo) => todo.id === selectedId) ?? null
  const day = useArcoBoardTodayActions({ t, snapshot, reload, runRoute, isSessionOpen, today })
  const frontTodo = snapshot?.todos.find((todo) => todo.id === day.frontFor?.todoId) ?? null
  const chaseTodo = snapshot?.todos.find((todo) => todo.id === day.chaseFor) ?? null
  const setFilter = <K extends keyof ArcoBoardFilters>(key: K, value: ArcoBoardFilters[K]): void =>
    setFilters((current) => ({ ...current, [key]: value }))
  const toggleSection = (key: string): void =>
    setToggled((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  const searchLabel = t('arcoBoard.search', 'Search tasks')
  const concludeFront = async (todoId: string): Promise<void> => {
    const api = window.api.arcoBoard
    const result = api ? await api.concludeFront(todoId).catch(() => null) : null
    if (result?.ok) {
      toast.success(result.message ?? t('arcoBoard.frontConcluded', 'Front concluding'))
    } else {
      toast.error(
        result?.message ?? t('arcoBoard.frontNotConcluded', 'The front was not concluded.')
      )
    }
  }
  const editTask = async (todoId: string, edit: ArcoBoardTaskEdit): Promise<string | null> => {
    const result = await runRoute('todo/edit', { ...edit, ref: todoId })
    return result.ok ? null : result.message
  }
  const createTask = async (task: ArcoBoardNewTask): Promise<string | null> => {
    const result = await runRoute('todo', {
      title: task.title,
      kind: task.kind,
      priority: task.priority,
      project: task.project || NO_PROJECT,
      ...(task.notes.trim() ? { notes: task.notes } : {})
    })
    if (!result.ok) {
      return result.message
    }
    const created = createdTodoId(result.data)
    if (created) {
      setSelectedId(created)
    }
    return null
  }
  const filterProject =
    filters.project !== ALL && filters.project !== NO_PROJECT ? filters.project : null

  return (
    <RailPage
      onKeyDown={(event) => {
        // Portaled dialogs and menus bubble here through React; their Esc is theirs.
        const inPage = event.target instanceof Node && event.currentTarget.contains(event.target)
        if (event.key !== 'Escape' || event.defaultPrevented || !inPage) {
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
        actions={
          <Button
            variant="outline"
            size="toolbar"
            onClick={() => {
              setCreateRound((round) => round + 1)
              setCreating(true)
            }}
            disabled={!snapshot}
          >
            <Plus className="size-3.5" />
            {t('arcoBoard.newTask', 'New task')}
          </Button>
        }
      />
      <ArcoBoardCreateDialog
        // A blank form, on the current project filter, every time it opens.
        key={`create:${createRound}`}
        open={creating}
        onOpenChange={setCreating}
        projects={projects}
        defaultProjectId={filterProject ?? selected?.projectId ?? null}
        onCreate={createTask}
      />
      <RailPageToolbar
        start={
          <>
            <RailPageViews<ArcoBoardGrouping>
              label={t('arcoBoard.grouping', 'Group tasks')}
              value={filters.grouping}
              onValueChange={(grouping) => setFilter('grouping', grouping)}
              items={[
                { value: 'today', label: t('arcoBoard.viewToday', 'Today') },
                { value: 'project', label: t('arcoBoard.byProject', 'By project') },
                { value: 'stage', label: t('arcoBoard.byStage', 'By stage') }
              ]}
            />
            <ArcoBoardAreaSwitch
              value={filters.area}
              onChange={(area) => setFilters((current) => filtersOnSide(current, projects, area))}
            />
          </>
        }
        end={
          <>
            <ArcoBoardChoice<string>
              value={filters.project}
              label={t('arcoBoard.field.project', 'Project')}
              options={projectFilterOptions(projects, filters.area, {
                all: t('arcoBoard.allProjects', 'All projects'),
                none: t('arcoBoard.noProject', 'No project')
              })}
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
              variant={filters.showDone ? 'secondary' : 'outline'}
              size="toolbar"
              aria-pressed={filters.showDone}
              onClick={() => setFilter('showDone', !filters.showDone)}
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
      {snapshot ? <ArcoApprovalQueue requests={snapshot.approvals ?? []} /> : null}
      {snapshot ? (
        <ArcoEscutaInbox
          inbox={escuta.inbox}
          onChanged={escuta.reload}
          onTaskCreated={setSelectedId}
        />
      ) : null}
      <RailPageBody className="flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {snapshot ? (
            <ArcoBoardTaskList
              rows={listed.rows}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onToggleSection={toggleSection}
              showProject={filters.grouping !== 'project'}
              showStage={filters.grouping === 'project'}
              isSessionOpen={isSessionOpen}
              today={today}
              actions={day.rowActions}
              header={<ArcoBoardTodaySummary summary={listed.summary} />}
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
            sessionOpen={selected.session ? isSessionOpen(selected.session) : false}
            onFocusSession={() =>
              selected.session && goToFront(selected.session, selected.sessions)
            }
            onClose={() => setSelectedId(null)}
            onEdit={(edit) => editTask(selected.id, edit)}
            todos={snapshot?.todos ?? []}
            onSelectTask={setSelectedId}
            actions={
              <>
                <Button size="sm" onClick={() => day.openFrontDialog(selected.id, false)}>
                  <Play className="size-3.5" />
                  {t('arcoBoard.openFront', 'Open a front')}
                </Button>
                {selected.session && isSessionOpen(selected.session) ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    title={t(
                      'arcoBoard.concludeFrontHint',
                      'Clean and pushed: the front runs its handoff and closes'
                    )}
                    onClick={() => void concludeFront(selected.id)}
                  >
                    <CircleCheckBig className="size-3.5" />
                    {t('arcoBoard.concludeFront', 'Conclude front')}
                  </Button>
                ) : null}
              </>
            }
          />
        ) : null}
        {frontTodo && day.frontFor ? (
          <ArcoBoardOpenFrontDialog
            // A fresh form (and prompt from the task as it is now) every time it opens.
            key={`front:${frontTodo.id}:${day.frontRound}`}
            todo={frontTodo}
            projects={projects}
            open
            onOpenChange={(open) => !open && day.closeFrontDialog()}
            onOpenFront={day.openFront}
            onMarkWorking={
              day.frontFor.start && !frontTodo.projectId
                ? () => day.markWorking(frontTodo.id)
                : undefined
            }
          />
        ) : null}
        {chaseTodo ? (
          <ArcoBoardChaseDialog
            key={`chase:${chaseTodo.id}`}
            todo={chaseTodo}
            nextChase={dayMonth(day.nextChase)}
            open
            onOpenChange={(open) => !open && day.closeChaseDialog()}
            onChase={(mode) => day.chaseTask(chaseTodo, mode)}
          />
        ) : null}
      </RailPageBody>
    </RailPage>
  )
}
