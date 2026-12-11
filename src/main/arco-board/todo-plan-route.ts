// `todo/plan` route (`orca todo plan`): the tasks the morning put in today, which Today lists as
// his steps; the rest of his own waits under Later.
import { localDateKey } from '../../shared/arco-board/business-days'
import type { TodoItem } from '../../shared/arco-board/task-types'
import type { BoardRouteDeps, RouteParams } from './todo-add-route'
import { failure, resolveTodo, type BoardRouteResult } from './todo-request-checks'

export type TodoPlanMode = 'set' | 'add' | 'remove' | 'clear' | 'show'
const MODES = new Set<string>(['set', 'add', 'remove', 'clear', 'show'])

function withPlan(todo: TodoItem, day: string | null): TodoItem {
  const next = { ...todo }
  if (day) {
    next.plannedFor = day
  } else {
    delete next.plannedFor
  }
  return next
}

/** Every ref is resolved before the first write, so one typo leaves the plan as it was. */
export function handleTodoPlan(
  params: RouteParams,
  { store }: BoardRouteDeps,
  today = localDateKey(new Date())
): BoardRouteResult {
  const mode = typeof params.mode === 'string' ? params.mode : 'show'
  if (!MODES.has(mode)) {
    return failure(`Modo desconhecido: ${mode}.`)
  }
  const refs = Array.isArray(params.refs)
    ? params.refs.filter((ref): ref is string => typeof ref === 'string' && Boolean(ref.trim()))
    : []
  if ((mode === 'set' || mode === 'add' || mode === 'remove') && refs.length === 0) {
    return failure('Informe as tarefas do dia (id ou trecho do titulo).')
  }
  const picked = new Set<string>()
  for (const ref of refs) {
    const found = resolveTodo(store, ref, 'pôr no dia')
    if ('error' in found) {
      return found.error
    }
    if (found.todo.completed && mode !== 'remove') {
      return failure(`A tarefa ${found.todo.id.slice(0, 8)} já está concluída. Nada foi gravado.`)
    }
    picked.add(found.todo.id)
  }
  const planned = (todo: TodoItem) => todo.plannedFor === today
  for (const todo of store.todos) {
    const keep =
      mode === 'set'
        ? picked.has(todo.id)
        : mode === 'add'
          ? planned(todo) || picked.has(todo.id)
          : mode === 'remove'
            ? planned(todo) && !picked.has(todo.id)
            : mode === 'clear'
              ? false
              : planned(todo)
    if (keep !== planned(todo)) {
      store.updateTodo(todo.id, (current) => withPlan(current, keep ? today : null))
    }
  }
  return { ok: true, data: { day: today, todos: store.todos.filter(planned) } }
}
