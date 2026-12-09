// Board snapshot -> the rows the page shows: filtered, grouped and flattened for one virtual list.
import {
  followUpDueDate,
  parseDateKey,
  type DateKey
} from '../../../../shared/arco-board/business-days'
import { todoArea } from '../../../../shared/arco-board/board-area'
import { normalizeTodoKind, todoStatusOf } from '../../../../shared/arco-board/task-kinds'
import type {
  BoardArea,
  BoardProject,
  TodoItem,
  TodoKind,
  TodoStatus
} from '../../../../shared/arco-board/task-types'
import {
  besideMother,
  groupByProject,
  groupByStage,
  groupByToday,
  recentFirst,
  type Entry
} from './arco-board-list-groups'
import { arcoTodayBucket, type ArcoBoardContext, type ArcoTodayBucket } from './arco-board-today'

export {
  ARCO_TODAY_BUCKETS,
  arcoDisplayTitle,
  dayOf,
  daysBetween,
  type ArcoBoardContext,
  type ArcoTodayBucket
} from './arco-board-today'

export type ArcoBoardGrouping = 'today' | 'project' | 'stage'

/** A board project id, `all`, or `none` (only tasks filed without a project). */
export type ArcoBoardProjectFilter = string

export type ArcoBoardFilters = {
  /** Work or personal by the task's project; `all` mixes both. */
  area: BoardArea | 'all'
  project: ArcoBoardProjectFilter
  kind: TodoKind | 'all'
  query: string
  showDone: boolean
  grouping: ArcoBoardGrouping
}

export const DEFAULT_ARCO_BOARD_FILTERS: ArcoBoardFilters = {
  area: 'all',
  project: 'all',
  kind: 'all',
  query: '',
  showDone: false,
  grouping: 'today'
}

export type ArcoBoardSectionRow = {
  type: 'section'
  key: string
  label: string
  /** One line under the label's meaning, beside it. */
  hint: string
  count: number
  collapsed: boolean
  /** The dot's colour; null for a project heading. */
  tone: ArcoTodayBucket | null
}

export type ArcoBoardTaskRow = {
  type: 'task'
  key: string
  todo: TodoItem
  kind: TodoKind
  status: TodoStatus
  /** Null for a finished task. */
  bucket: ArcoTodayBucket | null
  /** When the task entered its current stage. */
  stageSince: number
  /** Waiting on someone: the day it is due a chase. */
  followUpDue: DateKey | null
  projectName: string | null
  /** The task its child front was opened from, when it is still on the board. */
  motherTitle: string | null
  /** First and last row of its section, which the list frames as one box. */
  first: boolean
  last: boolean
}

export type ArcoBoardRow = ArcoBoardSectionRow | ArcoBoardTaskRow

export type ArcoBoardSectionLabels = {
  noProject: string
  noProjectHint: string
  done: string
  stage: (kind: TodoKind, status: TodoStatus, withKind: boolean) => string
  bucket: (bucket: ArcoTodayBucket) => string
  bucketHint: (bucket: ArcoTodayBucket) => string
}

export type ArcoBoardRows = {
  rows: ArcoBoardRow[]
  /** Tasks that pass every filter but `showDone`. */
  hiddenDone: number
  matched: number
  /** Open tasks that pass the filters, per Today section. */
  summary: Record<ArcoTodayBucket, number>
}

export const DONE_SECTION_KEY = 'done'

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** Every term must appear in the title, a tag, the id, the person or an ADO number (`#123`, `!45`). */
export function arcoBoardQueryMatcher(query: string): ((todo: TodoItem) => boolean) | null {
  const terms = fold(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) {
    return null
  }
  return (todo) => {
    const ado = todo.adoRef
    const haystack = fold(
      [
        todo.title,
        todo.id,
        todo.person ?? '',
        ...todo.tags.map((tag) => `#${tag}`),
        ado && ado.workItemId > 0 ? `#${ado.workItemId}` : '',
        ...(ado?.prs ?? []).map((pr) => `!${pr.id}`)
      ].join(' ')
    )
    return terms.every((term) => haystack.includes(term))
  }
}

function emptySummary(): Record<ArcoTodayBucket, number> {
  return { working: 0, ready: 0, chase: 0, waiting: 0, paused: 0 }
}

/**
 * `toggled` holds the sections he folded or unfolded against their default (Today's waiting and
 * paused sections open folded).
 */
export function buildArcoBoardRows(
  todos: readonly TodoItem[],
  projects: readonly BoardProject[],
  filters: ArcoBoardFilters,
  toggled: ReadonlySet<string>,
  labels: ArcoBoardSectionLabels,
  context: ArcoBoardContext
): ArcoBoardRows {
  const matches = arcoBoardQueryMatcher(filters.query)
  const projectName = new Map(projects.map((project) => [project.id, project.name]))
  const projectById = new Map(projects.map((project) => [project.id, project]))
  const titleOf = new Map(todos.map((todo) => [todo.id, todo.title]))
  const open: Entry[] = []
  const done: Entry[] = []
  const summary = emptySummary()
  for (const todo of todos) {
    if (filters.area !== 'all' && todoArea(todo, projectById) !== filters.area) {
      continue
    }
    if (filters.project === 'none' && todo.projectId && projectName.has(todo.projectId)) {
      continue
    }
    if (
      filters.project !== 'all' &&
      filters.project !== 'none' &&
      todo.projectId !== filters.project
    ) {
      continue
    }
    const kind = normalizeTodoKind(todo.kind)
    if (filters.kind !== 'all' && kind !== filters.kind) {
      continue
    }
    if (matches && !matches(todo)) {
      continue
    }
    const status = todoStatusOf(todo)
    const since = context.stageSince[todo.id] ?? todo.createdAt
    if (todo.completed) {
      done.push({ todo, kind, status, bucket: null, since, due: null })
      continue
    }
    const bucket = arcoTodayBucket(todo, status, kind, since, context)
    const due =
      bucket === 'chase' || bucket === 'waiting'
        ? followUpDueDate(since, todo.followUpAt)
        : bucket === 'paused'
          ? parseDateKey(todo.followUpAt)
          : null
    summary[bucket] += 1
    open.push({ todo, kind, status, bucket, since, due })
  }
  const groups =
    filters.grouping === 'today'
      ? groupByToday(open, labels)
      : filters.grouping === 'stage'
        ? groupByStage(open, filters.kind, labels)
        : groupByProject(open, projects, labels)
  if (filters.showDone && done.length > 0) {
    groups.push({
      key: DONE_SECTION_KEY,
      label: labels.done,
      hint: '',
      tone: null,
      entries: [...done].sort(recentFirst),
      foldedByDefault: false
    })
  }
  const rows: ArcoBoardRow[] = []
  for (const group of groups) {
    const isCollapsed = group.foldedByDefault !== toggled.has(group.key)
    rows.push({
      type: 'section',
      key: group.key,
      label: group.label,
      hint: group.hint,
      count: group.entries.length,
      collapsed: isCollapsed,
      tone: group.tone
    })
    if (isCollapsed) {
      continue
    }
    const ordered = besideMother(group.entries)
    ordered.forEach((entry, index) => {
      const { todo } = entry
      rows.push({
        type: 'task',
        key: todo.id,
        todo,
        kind: entry.kind,
        status: entry.status,
        bucket: entry.bucket,
        stageSince: entry.since,
        followUpDue: entry.due,
        projectName: todo.projectId ? (projectName.get(todo.projectId) ?? null) : null,
        motherTitle: todo.parentId ? (titleOf.get(todo.parentId) ?? null) : null,
        first: index === 0,
        last: index === ordered.length - 1
      })
    })
  }
  return {
    rows,
    hiddenDone: filters.showDone ? 0 : done.length,
    matched: open.length + (filters.showDone ? done.length : 0),
    summary
  }
}
