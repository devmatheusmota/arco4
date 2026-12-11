// `orca todo plan`: the day the morning set; only those tasks are his steps on Today.
import { isJsonRecord } from './json-record'
import { formatTodoTable } from './todo-cli-format'
import { dataOf } from './todo-cli-answer'
import type { TodoCliIo } from './todo-cli-run'
import { todoUsageError } from './todo-cli-usage'

export type TodoPlanArgs = {
  mode: 'set' | 'add' | 'remove' | 'clear' | 'show'
  refs: string[]
  json: boolean
}

/** `plan <ref>...` sets the day, `--add`/`--remove` change it, `--clear` empties it; bare, it shows. */
export function parseTodoPlan(args: readonly string[]): TodoPlanArgs {
  const parsed: TodoPlanArgs = { mode: 'show', refs: [], json: false }
  const modes: Record<string, TodoPlanArgs['mode']> = {
    '--add': 'add',
    '--remove': 'remove',
    '--clear': 'clear'
  }
  for (const arg of args) {
    if (arg === '--json') {
      parsed.json = true
    } else if (Object.hasOwn(modes, arg)) {
      if (parsed.mode !== 'show' && parsed.mode !== 'set') {
        throw todoUsageError('plan', 'orca todo plan: use so um de --add, --remove e --clear')
      }
      parsed.mode = modes[arg]
    } else if (arg.startsWith('--')) {
      throw todoUsageError('plan', `orca todo plan: opcao desconhecida: ${arg}`)
    } else {
      parsed.refs.push(arg)
      if (parsed.mode === 'show') {
        parsed.mode = 'set'
      }
    }
  }
  if (parsed.mode === 'clear' && parsed.refs.length > 0) {
    throw todoUsageError('plan', 'orca todo plan: --clear nao leva tarefas')
  }
  if ((parsed.mode === 'add' || parsed.mode === 'remove') && parsed.refs.length === 0) {
    throw todoUsageError('plan', `orca todo plan: informe as tarefas`)
  }
  return parsed
}

export async function runPlan(args: string[], io: TodoCliIo): Promise<void> {
  const { mode, refs, json } = parseTodoPlan(args)
  const answer = await io.post('todo/plan', { mode, refs })
  const data = dataOf(answer)
  const listed: unknown = data.todos
  const todos = Array.isArray(listed) ? listed.filter(isJsonRecord) : []
  if (json) {
    io.writeOut(`${JSON.stringify(todos)}\n`)
    return
  }
  const day = typeof data.day === 'string' ? data.day : ''
  io.writeOut(
    todos.length === 0 ? `dia ${day}: nada no dia\n` : `dia ${day}\n${formatTodoTable(todos)}`
  )
}
