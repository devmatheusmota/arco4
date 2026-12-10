// The board's "From escuta" box: the escuta's open items, and turning one into a task (filed here,
// then marked `tarefa` in the escuta with the task id), marking it done or discarding it.
import { ipcMain } from 'electron'
import {
  escutaTaskNotes,
  escutaTaskTitle,
  isEscutaItemAction,
  isEscutaItemId,
  notesMentionEscutaItem,
  type EscutaInbox,
  type EscutaItemActionResult
} from '../../shared/arco-board/escuta-items'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { readyArcoBoard, runBoardRoute } from './board-route-runner'
import { markEscutaItem, readEscutaInbox } from './escuta-bridge'

async function fileTask(itemId: string): Promise<EscutaItemActionResult> {
  const item = (await readEscutaInbox()).items.find((entry) => entry.id === itemId)
  if (!item) {
    return { ok: false, message: 'O item não está mais aberto na escuta.' }
  }
  // A session may have filed the same item already: the open task that names it is the task.
  const { store } = await readyArcoBoard()
  const filed = store.todos.find(
    (todo) => !todo.completed && notesMentionEscutaItem(todo.notes, item.id)
  )
  // A conversation's pending item lives in no repository: no project, and the person it is with.
  const created = filed
    ? null
    : await runBoardRoute(
        'todo',
        {
          title: escutaTaskTitle(item),
          kind: 'task',
          notes: escutaTaskNotes(item),
          project: 'none',
          ...(item.who ? { person: item.who } : {})
        },
        {},
        { source: 'ui' }
      )
  const todo = created?.ok && isJsonRecord(created.data) ? created.data.todo : null
  const todoId = filed?.id ?? (isJsonRecord(todo) && typeof todo.id === 'string' ? todo.id : null)
  if (!todoId) {
    return {
      ok: false,
      message: !created || created.ok ? 'A tarefa não foi criada.' : created.message
    }
  }
  const marked = await markEscutaItem(item.id, 'task', `Arco ${todoId.slice(0, 8)}`)
  return marked.ok
    ? { ok: true, todoId }
    : { ok: false, message: `Tarefa criada, mas ${marked.message.toLowerCase()}` }
}

export function registerArcoBoardEscutaHandlers(): void {
  ipcMain.handle('arcoBoard:getEscutaInbox', (): Promise<EscutaInbox> =>
    readEscutaInbox().catch((error: unknown) => ({
      available: true,
      items: [],
      error: String(error).slice(0, 200)
    }))
  )
  ipcMain.handle(
    'arcoBoard:actOnEscutaItem',
    async (_event, itemId: unknown, action: unknown): Promise<EscutaItemActionResult> => {
      if (!isEscutaItemId(itemId) || !isEscutaItemAction(action)) {
        return { ok: false, message: 'Pedido inválido.' }
      }
      try {
        return action === 'task' ? await fileTask(itemId) : await markEscutaItem(itemId, action)
      } catch (error) {
        return { ok: false, message: String(error).slice(0, 200) }
      }
    }
  )
}
