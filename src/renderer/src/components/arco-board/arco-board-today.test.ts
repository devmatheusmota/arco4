import { describe, expect, it } from 'vitest'
import { todoKindInitialStatus } from '../../../../shared/arco-board/task-kinds'
import type { TodoItem, TodoKind, TodoStatus } from '../../../../shared/arco-board/task-types'
import { arcoTodayBucket, type ArcoBoardContext } from './arco-board-today'

const LONG_AGO = Date.UTC(2026, 10, 2, 15)
const context: ArcoBoardContext = {
  stageSince: {},
  today: '2026-12-11',
  frontOpen: () => false,
  itemDone: (ref) => ref === 'closedTask'
}

function bucketOf(fields: Partial<TodoItem>, status: TodoStatus, kind: TodoKind = 'refinement') {
  const todo: TodoItem = {
    id: 'task',
    title: '[SPEC] card',
    completed: false,
    tags: [],
    priority: 'normal',
    kind,
    status,
    createdAt: LONG_AGO,
    ...fields
  }
  return arcoTodayBucket(todo, status, kind, LONG_AGO, context)
}

describe('Today buckets', () => {
  it('chases only an answer owed by someone named; any other hold is parked, a closed item frees it', () => {
    const waiting: TodoStatus = 'refinement_waiting_pm'
    const answer = { on: 'answer', since: LONG_AGO } as const
    expect(bucketOf({ wait: answer, person: 'Alice' }, todoKindInitialStatus('refinement'))).toBe(
      'chase'
    )
    expect(
      bucketOf({ wait: { on: 'item', ref: '#25457', since: LONG_AGO }, person: 'Alice' }, waiting)
    ).toBe('parked')
    expect(
      bucketOf({ wait: { on: 'event', what: 'tag PAUSADO sair', since: LONG_AGO } }, waiting)
    ).toBe('parked')
    expect(bucketOf({}, waiting)).toBe('parked')
    expect(bucketOf({ person: 'Alice' }, waiting)).toBe('chase')
    expect(bucketOf({ wait: { on: 'item', ref: 'closedTask', since: LONG_AGO } }, waiting)).toBe(
      'ready'
    )
    expect(bucketOf({ dueAt: '2026-12-10' }, 'refinement_ready')).toBe('now')
    expect(
      bucketOf({ dueAt: '2026-12-10', wait: answer, person: 'Alice' }, 'refinement_ready')
    ).toBe('chase')
  })
})
