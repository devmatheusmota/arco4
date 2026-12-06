// Board snapshot -> the rows the page shows: filtered, grouped and flattened for one virtual list.
import {
  normalizeTodoKind,
  TODO_KINDS,
  todoKindStatuses,
  todoStatusOf
} from '../../../../shared/arco-board/task-kinds'
import type {
  BoardProject,
  TodoItem,
  TodoKind,
  TodoStatus
} from '../../../../shared/arco-board/task-types'

export type ArcoBoardGrouping = 'project' | 'stage'

/** A board project id, `all`, or `none` (only tasks filed without a project). */
export type ArcoBoardProjectFilter = string

export type ArcoBoardFilters = {
  project: ArcoBoardProjectFilter
  kind: TodoKind | 'all'
  query: string
  showDone: boolean
  grouping: ArcoBoardGrouping
}

export const DEFAULT_ARCO_BOARD_FILTERS: ArcoBoardFilters = {
  project: 'all',
  kind: 'all',
  query: '',
  showDone: false,
  grouping: 'project'
}

export type ArcoBoardSectionRow = {
  type: 'section'
  key: string
  label: string
  count: number
  collapsed: boolean
}

export type ArcoBoardTaskRow = {
  type: 'task'
  key: string
  todo: TodoItem
  kind: TodoKind
  status: TodoStatus
  projectName: string | null
  /** The task its child front was opened from, when it is still on the board. */
  motherTitle: string | null
}

export type ArcoBoardRow = ArcoBoardSectionRow | ArcoBoardTaskRow

export type ArcoBoardSectionLabels = {
  noProject: string
  done: string
  stage: (kind: TodoKind, status: TodoStatus, withKind: boolean) => string
}

export type ArcoBoardRows = {
  rows: ArcoBoardRow[]
  /** Tasks that pass every filter but `showDone`. */
  hiddenDone: number
  matched: number
}

export const DONE_SECTION_KEY = 'done'
const NO_PROJECT_KEY = 'project:none'

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** Every term must appear in the title, a tag, the id or an ADO number (`#123`, `!45`). */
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
        ...todo.tags.map((tag) => `#${tag}`),
        ado && ado.workItemId > 0 ? `#${ado.workItemId}` : '',
        ...(ado?.prs ?? []).map((pr) => `!${pr.id}`)
      ].join(' ')
    )
    return terms.every((term) => haystack.includes(term))
  }
}

const PRIORITY_ORDER = { high: 0, normal: 1, low: 2 } as const

function byPriority(a: TodoItem, b: TodoItem): number {
  return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
}

function recentFirst(a: TodoItem, b: TodoItem): number {
  return (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt)
}

type Group = { key: string; label: string; todos: TodoItem[] }

function groupByProject(
  todos: TodoItem[],
  projects: readonly BoardProject[],
  labels: ArcoBoardSectionLabels
): Group[] {
  const byProject = new Map<string, TodoItem[]>()
  for (const todo of todos) {
    const key =
      todo.projectId && projects.some((p) => p.id === todo.projectId) ? todo.projectId : ''
    const list = byProject.get(key) ?? []
    list.push(todo)
    byProject.set(key, list)
  }
  const groups: Group[] = []
  for (const project of projects) {
    const list = byProject.get(project.id)
    if (list) {
      groups.push({ key: `project:${project.id}`, label: project.name, todos: list })
    }
  }
  const orphans = byProject.get('')
  if (orphans) {
    groups.push({ key: NO_PROJECT_KEY, label: labels.noProject, todos: orphans })
  }
  return groups
}

function groupByStage(
  todos: TodoItem[],
  kindFilter: TodoKind | 'all',
  labels: ArcoBoardSectionLabels
): Group[] {
  const byStage = new Map<string, TodoItem[]>()
  for (const todo of todos) {
    const key = `${normalizeTodoKind(todo.kind)}:${todoStatusOf(todo)}`
    const list = byStage.get(key) ?? []
    list.push(todo)
    byStage.set(key, list)
  }
  const groups: Group[] = []
  const kinds = kindFilter === 'all' ? TODO_KINDS : [kindFilter]
  for (const kind of kinds) {
    for (const status of todoKindStatuses(kind)) {
      const list = byStage.get(`${kind}:${status}`)
      if (list && status !== 'done') {
        groups.push({
          key: `stage:${kind}:${status}`,
          label: labels.stage(kind, status, kindFilter === 'all'),
          todos: list
        })
      }
    }
  }
  return groups
}

/** A child front's task right under its mother, when both are in the same group. */
function besideMother(todos: readonly TodoItem[]): TodoItem[] {
  const present = new Set(todos.map((todo) => todo.id))
  const isChild = (todo: TodoItem) => Boolean(todo.parentId && present.has(todo.parentId))
  const ordered: TodoItem[] = []
  const place = (todo: TodoItem, depth: number) => {
    ordered.push(todo)
    if (depth < 4) {
      todos
        .filter((child) => child.parentId === todo.id)
        .forEach((child) => place(child, depth + 1))
    }
  }
  todos.filter((todo) => !isChild(todo)).forEach((todo) => place(todo, 0))
  return ordered.length === todos.length ? ordered : [...todos]
}

export function buildArcoBoardRows(
  todos: readonly TodoItem[],
  projects: readonly BoardProject[],
  filters: ArcoBoardFilters,
  collapsed: ReadonlySet<string>,
  labels: ArcoBoardSectionLabels
): ArcoBoardRows {
  const matches = arcoBoardQueryMatcher(filters.query)
  const projectName = new Map(projects.map((project) => [project.id, project.name]))
  const titleOf = new Map(todos.map((todo) => [todo.id, todo.title]))
  const open: TodoItem[] = []
  const done: TodoItem[] = []
  for (const todo of todos) {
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
    if (filters.kind !== 'all' && normalizeTodoKind(todo.kind) !== filters.kind) {
      continue
    }
    if (matches && !matches(todo)) {
      continue
    }
    if (todo.completed) {
      done.push(todo)
    } else {
      open.push(todo)
    }
  }
  const groups =
    filters.grouping === 'stage'
      ? groupByStage(open, filters.kind, labels)
      : groupByProject(open, projects, labels)
  if (filters.showDone && done.length > 0) {
    groups.push({ key: DONE_SECTION_KEY, label: labels.done, todos: [...done].sort(recentFirst) })
  }
  const rows: ArcoBoardRow[] = []
  for (const group of groups) {
    const isCollapsed = collapsed.has(group.key)
    rows.push({
      type: 'section',
      key: group.key,
      label: group.label,
      count: group.todos.length,
      collapsed: isCollapsed
    })
    if (isCollapsed) {
      continue
    }
    const ordered = besideMother(
      group.key === DONE_SECTION_KEY ? group.todos : [...group.todos].sort(byPriority)
    )
    for (const todo of ordered) {
      rows.push({
        type: 'task',
        key: todo.id,
        todo,
        kind: normalizeTodoKind(todo.kind),
        status: todoStatusOf(todo),
        projectName: todo.projectId ? (projectName.get(todo.projectId) ?? null) : null,
        motherTitle: todo.parentId ? (titleOf.get(todo.parentId) ?? null) : null
      })
    }
  }
  return {
    rows,
    hiddenDone: filters.showDone ? 0 : done.length,
    matched: open.length + (filters.showDone ? done.length : 0)
  }
}
