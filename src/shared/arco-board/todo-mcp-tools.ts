// The five todo_* tools of the `arco` MCP server, literal from Arco 3 electron/mcp-server.cjs.
// The server validates args against inputSchema (+ atLeastOneOf), posts payload(args) plus the
// caller's sessionId to `route`, and on ok answers result(data, args) as structuredContent.
import { isJsonRecord } from './json-record'
import { ALL_STATUSES_HYPHEN, kindOf, statusesOf, statusOf, TODO_KINDS } from './task-kinds'

type SchemaProperty = {
  type: 'string' | 'boolean' | 'array'
  description: string
  minLength?: number
  maxLength?: number
  enum?: readonly string[]
  items?: { type: 'string' }
}

export type BoardMcpTool = {
  name: 'todo_list' | 'todo_show' | 'todo_add' | 'todo_edit' | 'todo_status'
  description: string
  inputSchema: {
    type: 'object'
    properties: Record<string, SchemaProperty>
    required?: string[]
    additionalProperties: false
  }
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean }
  /** todo_edit refuses `nothing to change: pass at least one of <these, comma separated>`. */
  atLeastOneOf?: readonly string[]
  route: 'todo' | 'todo/list' | 'todo/show' | 'todo/edit'
  payload: (args: Record<string, unknown>) => Record<string, unknown>
  result: (data: unknown, args: Record<string, unknown>) => Record<string, unknown>
}

const STATUS_HELP =
  'Statuses depend on the task kind (todo_show lists them). todo, in-progress and review also work on any kind: its first stage, start and hand-back'
const PRIORITIES = ['high', 'normal', 'low']

const string = (description: string, extra: Partial<SchemaProperty> = {}): SchemaProperty => ({
  type: 'string',
  description,
  ...extra
})
const flag = (description: string): SchemaProperty => ({ type: 'boolean', description })
const strings = (description: string): SchemaProperty => ({
  type: 'array',
  items: { type: 'string' },
  description
})
const ref = string('Task: short id from todo_list, full id, or a unique piece of its title', {
  minLength: 1
})
const sessionArg = string(
  '"current" ties the task to the calling pane; a pane reference ties it there'
)

function pick(source: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(
    keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]])
  )
}

/** A task as the route answered it (underscore statuses, every field). */
type RawTodo = Readonly<Record<string, unknown>>

function todoIn(data: unknown): RawTodo | null {
  return isJsonRecord(data) && isJsonRecord(data.todo) ? data.todo : null
}

function todosIn(data: unknown): RawTodo[] {
  return isJsonRecord(data) && Array.isArray(data.todos) ? data.todos.filter(isJsonRecord) : []
}

/** A listing row: what picks a task out, not everything it holds. */
export function todoRow(todo: RawTodo): Record<string, unknown> {
  return {
    ref: String(todo.id ?? '').slice(0, 8),
    id: todo.id,
    title: todo.title,
    kind: kindOf(todo),
    status: statusOf(todo),
    priority: todo.priority ?? 'normal',
    tags: todo.tags ?? [],
    ...(isJsonRecord(todo.session) && todo.session.id
      ? { session: String(todo.session.id).slice(0, 8) }
      : {})
  }
}

function todoResult(data: unknown): Record<string, unknown> {
  const todo = todoIn(data)
  return { todo: todo ? { ...todoRow(todo), notes: todo.notes ?? '' } : null }
}

function tool(
  definition: Omit<BoardMcpTool, 'inputSchema' | 'annotations'> & {
    properties: Record<string, SchemaProperty>
    required?: string[]
    readOnly?: boolean
  }
): BoardMcpTool {
  const { properties, required, readOnly, ...rest } = definition
  return {
    ...rest,
    inputSchema: {
      type: 'object',
      properties,
      ...(required ? { required } : {}),
      additionalProperties: false
    },
    annotations: { readOnlyHint: Boolean(readOnly), destructiveHint: false, openWorldHint: false }
  }
}

const TODO_EDIT_FIELDS = [
  'title',
  'tags',
  'addTags',
  'removeTags',
  'kind',
  'status',
  'priority',
  'notes',
  'appendNotes',
  'project',
  'session',
  'clearSession'
]

export const TODO_MCP_TOOLS: readonly BoardMcpTool[] = [
  tool({
    name: 'todo_list',
    description: 'Tasks on the board, with the short id the other todo tools take.',
    readOnly: true,
    properties: {
      project: string('Only the tasks filed under this project (name or id)'),
      kind: string('Only the tasks of this kind', { enum: TODO_KINDS }),
      status: string('Only the tasks in this status', { enum: ALL_STATUSES_HYPHEN })
    },
    route: 'todo/list',
    payload: (args) => pick(args, ['project']),
    result: (data, args) => ({
      todos: todosIn(data)
        .map(todoRow)
        .filter((todo) => !args.kind || todo.kind === args.kind)
        .filter((todo) => !args.status || todo.status === args.status)
    })
  }),
  tool({
    name: 'todo_show',
    description: 'One task in full: notes, tags, priority, project and the session that holds it.',
    readOnly: true,
    properties: { ref },
    required: ['ref'],
    route: 'todo/show',
    payload: (args) => ({ ref: args.ref }),
    result: (data) => {
      const todo = todoIn(data)
      return {
        todo: todo
          ? {
              ...todo,
              kind: kindOf(todo),
              status: statusOf(todo),
              statuses: statusesOf(kindOf(todo))
            }
          : null,
        projectName: (isJsonRecord(data) ? data.projectName : null) ?? null
      }
    }
  }),
  tool({
    name: 'todo_add',
    description:
      'Creates a task. Without `project` it is filed under the project owning the caller directory; a project that does not exist is an error.',
    properties: {
      title: string('Task title', { minLength: 1 }),
      tags: strings('Tags, without #'),
      project: string('Project name or id'),
      kind: string('What kind of work it is (default general); decides its statuses', {
        enum: TODO_KINDS
      }),
      status: string(`Initial status (default: the kind's first stage). ${STATUS_HELP}`, {
        enum: ALL_STATUSES_HYPHEN
      }),
      priority: string('Priority (default normal)', { enum: PRIORITIES }),
      notes: string('Notes'),
      session: sessionArg,
      force: flag('Take the task even when another session holds it')
    },
    required: ['title'],
    route: 'todo',
    payload: (args) => ({
      title: args.title,
      tags: args.tags ?? [],
      ...pick(args, ['project', 'kind', 'status', 'priority', 'notes', 'session', 'force'])
    }),
    result: todoResult
  }),
  tool({
    name: 'todo_edit',
    description: 'Changes a task. Only the fields given change; the rest stay as they are.',
    properties: {
      ref,
      title: string('New title', { minLength: 1 }),
      tags: strings('Replaces every tag'),
      addTags: strings('Tags to add'),
      removeTags: strings('Tags to remove'),
      kind: string('New kind; a status the new kind lacks moves to its first stage', {
        enum: TODO_KINDS
      }),
      status: string(`New status. ${STATUS_HELP}`, { enum: ALL_STATUSES_HYPHEN }),
      priority: string('New priority', { enum: PRIORITIES }),
      notes: string('Replaces the notes'),
      appendNotes: string('Appended to the notes on a new line'),
      project: string('Moves the task to this project; an empty string leaves it in none'),
      session: sessionArg,
      clearSession: flag('Unties the task from its session'),
      force: flag('Take the task even when another session holds it')
    },
    required: ['ref'],
    atLeastOneOf: TODO_EDIT_FIELDS,
    route: 'todo/edit',
    payload: (args) => args,
    result: todoResult
  }),
  tool({
    name: 'todo_status',
    description: `Moves a task to another stage of its kind. ${STATUS_HELP}; paused and done exist on every kind.`,
    properties: { ref, status: string('New status', { enum: ALL_STATUSES_HYPHEN }) },
    required: ['ref', 'status'],
    route: 'todo/edit',
    payload: (args) => ({ ref: args.ref, status: args.status }),
    result: todoResult
  })
]
