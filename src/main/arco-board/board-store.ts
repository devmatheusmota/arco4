// In-memory board with one journal line per change and one history line per status transition.
import {
  normalizeTodoKind,
  statusBelongsToKind,
  todoKindInitialStatus,
  todoStatusOf
} from '../../shared/arco-board/task-kinds'
import {
  applyTodoStatus,
  openTaskInsertIndex,
  placeTodoInList
} from '../../shared/arco-board/task-normalization'
import type {
  BoardProject,
  TodoEventSource,
  TodoItem,
  TodoKind,
  TodoStatus
} from '../../shared/arco-board/task-types'
import { BoardJournal, type BoardLoadReport } from './board-journal'
import type { BoardMeta, BoardState } from './board-snapshot-codec'
import { createTaskId, SHORT_ID_LENGTH } from './task-id'
import { TodoEventsLog } from './todo-events-log'

export type BoardChange = { kind: 'todos' | 'projects' | 'meta' | 'all' }

export class BoardStore {
  private state: BoardState
  private readonly listeners = new Set<(change: BoardChange) => void>()
  readonly journal: BoardJournal
  readonly events: TodoEventsLog
  readonly loadReport: BoardLoadReport

  constructor(readonly dir: string) {
    this.journal = new BoardJournal(dir, () => this.state)
    this.events = new TodoEventsLog(dir)
    const { state, report } = this.journal.load()
    this.state = state
    this.loadReport = report
  }

  get todos(): readonly TodoItem[] {
    return this.state.todos
  }

  get projects(): readonly BoardProject[] {
    return this.state.projects
  }

  get meta(): BoardMeta {
    return this.state.meta
  }

  getTodo(id: string): TodoItem | null {
    return this.state.todos.find((todo) => todo.id === id) ?? null
  }

  subscribe(listener: (change: BoardChange) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notify(change: BoardChange): void {
    for (const listener of this.listeners) {
      try {
        listener(change)
      } catch (error) {
        console.error('[arco-board] change listener failed:', error)
      }
    }
  }

  private commitTodos(todos: TodoItem[], changed: TodoItem): void {
    this.state = { ...this.state, todos }
    this.journal.record({ op: 'todo', todo: changed, at: todos.indexOf(changed) })
    this.notify({ kind: 'todos' })
  }

  private recordTransition(todo: TodoItem, from: TodoStatus | null, source: TodoEventSource) {
    const to = todoStatusOf(todo)
    if (from === to) {
      return
    }
    const kind = normalizeTodoKind(todo.kind)
    this.events.append([{ id: todo.id, from, to, kind, at: Date.now(), source }])
  }

  newTaskId(): string {
    const taken = new Set(
      this.state.todos.map((todo) => todo.id.slice(0, SHORT_ID_LENGTH).toLowerCase())
    )
    return createTaskId((shortId) => taken.has(shortId.toLowerCase()))
  }

  /** Inserts a new open task above the finished block. */
  addTodo(todo: TodoItem, source: TodoEventSource): TodoItem {
    const todos = [...this.state.todos]
    todos.splice(openTaskInsertIndex(todos), 0, todo)
    this.commitTodos(todos, todo)
    this.recordTransition(todo, null, source)
    return todo
  }

  /** Content change that keeps the task where it is. */
  updateTodo(id: string, change: (todo: TodoItem) => TodoItem): TodoItem | null {
    const current = this.getTodo(id)
    if (!current) {
      return null
    }
    const next = change(current)
    if (next === current) {
      return current
    }
    this.commitTodos(
      this.state.todos.map((todo) => (todo.id === id ? next : todo)),
      next
    )
    return next
  }

  /** Moves to a status already resolved against the kind; done sinks, reopened rises. */
  setStatus(id: string, status: TodoStatus, source: TodoEventSource): TodoItem | null {
    const current = this.getTodo(id)
    if (!current) {
      return null
    }
    const from = todoStatusOf(current)
    if (status === from) {
      return current
    }
    const next = applyTodoStatus(current, status)
    this.commitTodos(placeTodoInList(this.state.todos, next), next)
    this.recordTransition(next, from, source)
    return next
  }

  /** A stage the new kind lacks moves to its first stage; paused and done survive. */
  setKind(id: string, kind: TodoKind, source: TodoEventSource): TodoItem | null {
    const current = this.getTodo(id)
    if (!current || kind === normalizeTodoKind(current.kind)) {
      return current
    }
    const from = todoStatusOf(current)
    const status = statusBelongsToKind(from, kind) ? from : todoKindInitialStatus(kind)
    const next: TodoItem = { ...applyTodoStatus(current, status), kind }
    if (kind === 'general') {
      delete next.kind
    }
    this.commitTodos(
      this.state.todos.map((todo) => (todo.id === id ? next : todo)),
      next
    )
    this.recordTransition(next, from, source)
    return next
  }

  deleteTodo(id: string): TodoItem | null {
    const current = this.getTodo(id)
    if (!current) {
      return null
    }
    this.state = { ...this.state, todos: this.state.todos.filter((todo) => todo.id !== id) }
    this.journal.record({ op: 'todo-del', id })
    const tombstones = [...new Set([...(this.state.meta.tombstones ?? []), id])]
    this.setMeta({ ...this.state.meta, tombstones })
    this.notify({ kind: 'todos' })
    return current
  }

  putProject(project: BoardProject): BoardProject {
    const index = this.state.projects.findIndex((entry) => entry.id === project.id)
    const projects = [...this.state.projects]
    if (index === -1) {
      projects.push(project)
    } else {
      projects[index] = project
    }
    this.state = { ...this.state, projects }
    this.journal.record({ op: 'project', project, at: projects.indexOf(project) })
    this.notify({ kind: 'projects' })
    return project
  }

  setMeta(meta: BoardMeta): void {
    this.state = { ...this.state, meta }
    this.journal.record({ op: 'meta', meta })
    this.notify({ kind: 'meta' })
  }

  /** Waits out a background compaction; call before computing a state for replaceAll. */
  whenIdle(): Promise<void> {
    return this.journal.idle()
  }

  /** Bulk replacement (the import): one snapshot write instead of a journal line per task. */
  replaceAll(state: BoardState): void {
    this.state = state
    this.journal.writeSnapshotSync()
    this.notify({ kind: 'all' })
  }

  async close(): Promise<void> {
    this.listeners.clear()
    await this.journal.close()
  }
}
