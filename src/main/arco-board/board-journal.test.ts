import { appendFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { TodoItem } from '../../shared/arco-board/task-types'
import { boardJournalFile } from './board-journal'
import { BoardStore } from './board-store'

function task(id: string, title: string): TodoItem {
  return { id, title, completed: false, tags: [], priority: 'normal', status: 'todo', createdAt: 1 }
}

describe('board persistence', () => {
  let dir: string
  const stores: BoardStore[] = []
  const open = async (): Promise<BoardStore> => {
    const store = await BoardStore.open(dir)
    stores.push(store)
    return store
  }
  const journalFiles = (): string[] =>
    readdirSync(dir)
      .filter((name) => name.startsWith('board-journal-'))
      .sort()
  const journalLines = (): string[] =>
    journalFiles().flatMap((name) =>
      readFileSync(join(dir, name), 'utf8').split('\n').filter(Boolean)
    )

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'arco-board-journal-'))
  })

  afterEach(async () => {
    await Promise.all(stores.splice(0).map((store) => store.close()))
    rmSync(dir, { recursive: true, force: true })
  })

  it('journals one line per edit and reopens to the same board, order included', async () => {
    const store = await open()
    store.addTodo(task('aaaaaaaaaaaaaaaaaaaaa', 'one'), 'cli')
    store.addTodo(task('bbbbbbbbbbbbbbbbbbbbb', 'two'), 'cli')
    store.setStatus('aaaaaaaaaaaaaaaaaaaaa', 'done', 'cli')
    store.updateTodo('bbbbbbbbbbbbbbbbbbbbb', (todo) => ({ ...todo, notes: 'x'.repeat(32_000) }))
    store.addTodo(task('ccccccccccccccccccccc', 'three'), 'cli')
    store.deleteTodo('bbbbbbbbbbbbbbbbbbbbb')
    await store.written()
    // 5 task writes + 1 delete + 1 tombstone meta line; nothing else rewrites the board.
    expect(journalLines()).toHaveLength(7)
    const reopened = await open()
    expect(reopened.todos).toEqual(store.todos)
    expect(reopened.todos.map((todo) => todo.title)).toEqual(['three', 'one'])
    expect(reopened.meta.tombstones).toEqual(['bbbbbbbbbbbbbbbbbbbbb'])
    expect((await reopened.events.readAll()).map((event) => [event.from, event.to])).toEqual([
      [null, 'todo'],
      [null, 'todo'],
      ['todo', 'done'],
      [null, 'todo']
    ])
  })

  it('skips a torn last line, appends to a fresh file, and compaction retires the torn one', async () => {
    const store = await open()
    store.addTodo(task('aaaaaaaaaaaaaaaaaaaaa', 'one'), 'cli')
    await store.close()
    appendFileSync(join(dir, boardJournalFile(1)), '{"seq":99,"op":"todo","at":0,"todo":{"id":"zz')
    const reopened = await open()
    expect(reopened.loadReport).toMatchObject({ tornTail: true, skippedLines: 1, replayed: 1 })
    reopened.addTodo(task('bbbbbbbbbbbbbbbbbbbbb', 'two'), 'cli')
    await reopened.written()
    expect(journalFiles()).toEqual([boardJournalFile(1), boardJournalFile(2)])
    await reopened.journal.compact()
    expect(journalFiles()).toEqual([])
    const third = await open()
    expect(third.todos.map((todo) => todo.title)).toEqual(['one', 'two'])
    expect(third.loadReport).toMatchObject({ tornTail: false, skippedLines: 0, replayed: 0 })
  })

  it('compaction writes an atomic snapshot and keeps edits made while it runs', async () => {
    const store = await open()
    store.addTodo(task('aaaaaaaaaaaaaaaaaaaaa', 'one'), 'cli')
    const compaction = store.journal.compact()
    store.addTodo(task('bbbbbbbbbbbbbbbbbbbbb', 'during'), 'cli')
    await compaction
    await store.written()
    expect(journalFiles()).toEqual([boardJournalFile(2)])
    expect(journalLines()).toHaveLength(1)
    expect(readdirSync(dir).filter((name) => name.endsWith('.tmp'))).toEqual([])
    const reopened = await open()
    expect(reopened.todos.map((todo) => todo.title)).toEqual(['one', 'during'])
    expect(reopened.loadReport).toMatchObject({ snapshotSeq: 1, replayed: 1 })
  })
})
