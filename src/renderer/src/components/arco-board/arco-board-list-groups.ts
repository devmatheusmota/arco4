// Today, project and stage groupings of the board's rows, each in the order he reads it.
import type { DateKey } from '../../../../shared/arco-board/business-days'
import { TODO_KINDS, todoKindStatuses } from '../../../../shared/arco-board/task-kinds'
import type {
  BoardProject,
  TodoItem,
  TodoKind,
  TodoStatus
} from '../../../../shared/arco-board/task-types'
import type { ArcoBoardSectionLabels } from './arco-board-list-model'
import {
  ARCO_DAY_SECTIONS,
  ARCO_TODAY_BUCKETS,
  SECTION_OF_BUCKET,
  type ArcoTodayBucket
} from './arco-board-today'

const NO_PROJECT_KEY = 'project:none'

export type Entry = {
  todo: TodoItem
  kind: TodoKind
  status: TodoStatus
  bucket: ArcoTodayBucket | null
  since: number
  due: DateKey | null
}

const PRIORITY_ORDER = { high: 0, normal: 1, low: 2 } as const
const BUCKET_ORDER = new Map(ARCO_TODAY_BUCKETS.map((bucket, index) => [bucket, index]))

function byPriority(a: Entry, b: Entry): number {
  return PRIORITY_ORDER[a.todo.priority] - PRIORITY_ORDER[b.todo.priority]
}

function oldestFirst(a: Entry, b: Entry): number {
  return a.since - b.since
}

function byDue(a: Entry, b: Entry): number {
  return (a.due ?? '').localeCompare(b.due ?? '') || oldestFirst(a, b)
}

/** His steps: high first, then the one waiting longest. */
export function stepOrder(a: Entry, b: Entry): number {
  return byPriority(a, b) || oldestFirst(a, b)
}

/** Today: due first by date, a chase by the day it is due, the set-aside newest first. */
function todayOrder(bucket: ArcoTodayBucket): (a: Entry, b: Entry) => number {
  if (bucket === 'now' || bucket === 'chase') {
    return byDue
  }
  if (bucket === 'paused' || bucket === 'parked') {
    return (a, b) => b.since - a.since
  }
  return stepOrder
}

function bucketThenPriority(a: Entry, b: Entry): number {
  const rank = (entry: Entry) => BUCKET_ORDER.get(entry.bucket ?? 'paused') ?? 0
  return rank(a) - rank(b) || byPriority(a, b) || oldestFirst(a, b)
}

export function recentFirst(a: Entry, b: Entry): number {
  return (b.todo.completedAt ?? b.todo.createdAt) - (a.todo.completedAt ?? a.todo.createdAt)
}

export type Group = {
  key: string
  label: string
  hint: string
  entries: Entry[]
  foldedByDefault: boolean
}

/** Three sections; inside each, the buckets in the order of the day (due first, chases last). */
export function groupByToday(entries: Entry[], labels: ArcoBoardSectionLabels): Group[] {
  return ARCO_DAY_SECTIONS.flatMap((section) => {
    const list = ARCO_TODAY_BUCKETS.filter(
      (bucket) => SECTION_OF_BUCKET[bucket] === section
    ).flatMap((bucket) =>
      entries.filter((entry) => entry.bucket === bucket).sort(todayOrder(bucket))
    )
    return list.length === 0
      ? []
      : [
          {
            key: `today:${section}`,
            label: labels.section(section),
            hint: labels.sectionHint(section),
            entries: list,
            foldedByDefault: section !== 'yours'
          }
        ]
  })
}

export function groupByProject(
  entries: Entry[],
  projects: readonly BoardProject[],
  labels: ArcoBoardSectionLabels
): Group[] {
  const byProject = new Map<string, Entry[]>()
  for (const entry of entries) {
    const id = entry.todo.projectId
    const key = id && projects.some((p) => p.id === id) ? id : ''
    const list = byProject.get(key) ?? []
    list.push(entry)
    byProject.set(key, list)
  }
  const group = (key: string, label: string, hint: string, list: Entry[]): Group => ({
    key,
    label,
    hint,
    entries: [...list].sort(bucketThenPriority),
    foldedByDefault: false
  })
  const groups: Group[] = []
  for (const project of projects) {
    const list = byProject.get(project.id)
    if (list) {
      groups.push(group(`project:${project.id}`, project.name, '', list))
    }
  }
  const orphans = byProject.get('')
  if (orphans) {
    groups.push(group(NO_PROJECT_KEY, labels.noProject, labels.noProjectHint, orphans))
  }
  return groups
}

export function groupByStage(
  entries: Entry[],
  kindFilter: TodoKind | 'all',
  labels: ArcoBoardSectionLabels
): Group[] {
  const byStage = new Map<string, Entry[]>()
  for (const entry of entries) {
    const key = `${entry.kind}:${entry.status}`
    const list = byStage.get(key) ?? []
    list.push(entry)
    byStage.set(key, list)
  }
  const groups: (Group & { rank: number })[] = []
  const kinds = kindFilter === 'all' ? TODO_KINDS : [kindFilter]
  for (const kind of kinds) {
    for (const status of todoKindStatuses(kind)) {
      const list = byStage.get(`${kind}:${status}`)
      if (list && status !== 'done') {
        const sorted = [...list].sort(bucketThenPriority)
        const bucket = sorted[0]?.bucket ?? 'paused'
        groups.push({
          key: `stage:${kind}:${status}`,
          label: labels.stage(kind, status, kindFilter === 'all'),
          hint: labels.section(SECTION_OF_BUCKET[bucket]),
          rank: BUCKET_ORDER.get(bucket) ?? 0,
          entries: sorted,
          foldedByDefault: bucket === 'paused'
        })
      }
    }
  }
  // Stages in the order of the day: what he works on first, what is set aside last.
  return groups.sort((a, b) => a.rank - b.rank)
}

/** A child front's task right under its mother, when both are in the same group. */
export function besideMother(entries: readonly Entry[]): Entry[] {
  const present = new Set(entries.map((entry) => entry.todo.id))
  const isChild = (entry: Entry) => Boolean(entry.todo.parentId && present.has(entry.todo.parentId))
  const ordered: Entry[] = []
  const place = (entry: Entry, depth: number) => {
    ordered.push(entry)
    if (depth < 4) {
      entries
        .filter((child) => child.todo.parentId === entry.todo.id)
        .forEach((child) => place(child, depth + 1))
    }
  }
  entries.filter((entry) => !isChild(entry)).forEach((entry) => place(entry, 0))
  return ordered.length === entries.length ? ordered : [...entries]
}
