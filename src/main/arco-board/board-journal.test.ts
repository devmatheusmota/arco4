import { appendFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { TodoItem } from '../../shared/arco-board/task-types'
import { BOARD_JOURNAL_FILE } from './board-journal'
import { BoardStore } from './board-store'

function task(id: string, title: string): TodoItem {
  return { id, title, completed: false, tags: [], priority: 'normal', status: 'todo', createdAt: 1 }
}

describe('board persistence', () => {
  let dir: string
  const stores: BoardStore[] = []
  const open = (): BoardStore => {
    const store = new BoardStore(dir)
    stores.push(store)
    return store
  }
  const journalLines = (): string[] =>
    readFileSync(join(dir, BOARD_JOURNAL_FILE), 'utf8').split('\n').filter(Boolean)

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'arco-board-journal-'))
  })

  afterEach(async () => {
    await Promise.all(stores.splice(0).map((store) => store.close()))
    rmSync(dir, { recursive: true, force: true })
  })

  it('journals one line per edit and reopens to the same board, order included', () => {
    const store = open()
    store.addTodo(task('aaaaaaaaaaaaaaaaaaaaa', 'one'), 'cli')
    store.addTodo(task('bbbbbbbbbbbbbbbbbbbbb', 'two'), 'cli')
    store.setStatus('aaaaaaaaaaaaaaaaaaaaa', 'done', 'cli')
    store.updateTodo('bbbbbbbbbbbbbbbbbbbbb', (todo) => ({ ...todo, notes: 'x'.repeat(32_000) }))
    store.addTodo(task('ccccccccccccccccccccc', 'three'), 'cli')
    store.deleteTodo('bbbbbbbbbbbbbbbbbbbbb')
    // 5 task writes + 1 delete + 1 tombstone meta line; nothing else rewrites the board.
    expect(journalLines()).toHaveLength(7)
    const reopened = new BoardStore(dir)
    stores.push(reopened)
    expect(reopened.todos).toEqual(store.todos)
    expect(reopened.todos.map((todo) => todo.title)).toEqual(['three', 'one'])
    expect(reopened.meta.tombstones).toEqual(['bbbbbbbbbbbbbbbbbbbbb'])
    expect(reopened.events.readAll().map((event) => [event.from, event.to])).toEqual([
      [null, 'todo'],
      [null, 'todo'],
      ['todo', 'done'],
      [null, 'todo']
    ])
  })

  it('drops a torn last line, and the next append lands on a clean line', () => {
    const store = open()
    store.addTodo(task('aaaaaaaaaaaaaaaaaaaaa', 'one'), 'cli')
    appendFileSync(join(dir, BOARD_JOURNAL_FILE), '{"seq":99,"op":"todo","at":0,"todo":{"id":"zz')
    const reopened = new BoardStore(dir)
    stores.push(reopened)
    expect(reopened.loadReport.tornTail).toBe(true)
    reopened.addTodo(task('bbbbbbbbbbbbbbbbbbbbb', 'two'), 'cli')
    const third = new BoardStore(dir)
    stores.push(third)
    expect(third.todos.map((todo) => todo.title)).toEqual(['one', 'two'])
    expect(third.loadReport.skippedLines).toBe(0)
  })

  it('compaction folds the journal into an atomic snapshot and keeps edits made meanwhile', async () => {
    const store = open()
    store.addTodo(task('aaaaaaaaaaaaaaaaaaaaa', 'one'), 'cli')
    const compaction = store.journal.compact()
    store.addTodo(task('bbbbbbbbbbbbbbbbbbbbb', 'during'), 'cli')
    await compaction
    expect(journalLines()).toHaveLength(1)
    expect(readdirSync(dir).filter((name) => name.endsWith('.tmp'))).toEqual([])
    const reopened = new BoardStore(dir)
    stores.push(reopened)
    expect(reopened.todos.map((todo) => todo.title)).toEqual(['one', 'during'])
    expect(reopened.loadReport).toMatchObject({ snapshotSeq: 1, replayed: 1 })
  })
})
