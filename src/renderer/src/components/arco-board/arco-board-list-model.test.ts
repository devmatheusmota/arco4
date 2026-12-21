import { describe, expect, it } from 'vitest'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import {
  buildArcoBoardRows,
  DEFAULT_ARCO_BOARD_FILTERS,
  type ArcoBoardContext,
  type ArcoBoardSectionLabels
} from './arco-board-list-model'

const TODAY = '2026-12-15'
const context: ArcoBoardContext = {
  stageSince: {},
  today: TODAY,
  frontOpen: () => false,
  itemDone: () => false
}
const labels: ArcoBoardSectionLabels = {
  noProject: '',
  noProjectHint: '',
  done: '',
  stage: () => '',
  section: (section) => section,
  sectionHint: () => ''
}

function steps(count: number, plannedFor?: string): TodoItem[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `task${index}`,
    title: `[SPEC] card ${index}`,
    completed: false,
    tags: [],
    priority: 'normal',
    kind: 'refinement',
    status: 'refinement_ready',
    createdAt: Date.UTC(2026, 11, 1) + index,
    ...(plannedFor && index < 2 ? { plannedFor } : {})
  }))
}

function dayOf(todos: TodoItem[]) {
  const { rows } = buildArcoBoardRows(
    todos,
    [],
    DEFAULT_ARCO_BOARD_FILTERS,
    new Set(),
    labels,
    context
  )
  return Object.fromEntries(
    rows.flatMap((row) => (row.type === 'section' ? [[row.label, row.count]] : []))
  )
}

describe('Today steps', () => {
  it('holds every step of his without a plan, and only the planned ones with one', () => {
    expect(dayOf(steps(19))).toEqual({ yours: 19 })
    expect(dayOf(steps(19, TODAY))).toEqual({ yours: 2, aside: 17 })
    expect(dayOf(steps(19, '2026-12-14'))).toEqual({ yours: 19 })
  })
})
