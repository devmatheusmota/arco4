import { describe, expect, it } from 'vitest'
import { TODO_KINDS, todoKindStatuses } from '../../../../shared/arco-board/task-kinds'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import { arcoTodayBucket } from './arco-board-today'
import { arcoTaskButton } from './arco-board-task-move'

const TODAY = '2026-12-21'
const NOW = Date.UTC(2026, 11, 21, 15)
const front = { id: 'repo::/work/front', linkedAt: NOW }

function buttonsOf(fields: Partial<TodoItem>, frontOpen: boolean) {
  return TODO_KINDS.flatMap((kind) =>
    todoKindStatuses(kind)
      .filter((status) => status !== 'done')
      .map((status) => {
        const todo: TodoItem = {
          id: 'task',
          title: '[TASK] card',
          completed: false,
          tags: [],
          priority: 'normal',
          kind,
          status,
          createdAt: NOW,
          ...fields
        }
        const bucket = arcoTodayBucket(todo, status, kind, NOW, {
          stageSince: {},
          today: TODAY,
          frontOpen: () => frontOpen,
          itemDone: () => false
        })
        return arcoTaskButton(todo, status, bucket, frontOpen)
      })
  )
}

describe('the button of a row', () => {
  it('goes to the open front at every stage, due today or not', () => {
    expect(new Set(buttonsOf({ session: front }, true))).toEqual(new Set(['go']))
    expect(new Set(buttonsOf({ session: front, dueAt: TODAY }, true))).toEqual(new Set(['go']))
  })

  it('never offers Start on a task whose front already ran', () => {
    expect(new Set(buttonsOf({ session: front, dueAt: TODAY }, false))).toEqual(
      new Set(['resume', null])
    )
  })
})
