// The board's "From escuta" box: the escuta's open items, and turning one into a task (filed here,
// then marked `tarefa` in the escuta with the task id) or discarding it.
import { ipcMain } from 'electron'
import {
  escutaTaskNotes,
  escutaTaskTitle,
  isEscutaItemId,
  type EscutaInbox,
  type EscutaItemActionResult
} from '../../shared/arco-board/escuta-items'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { runBoardRoute } from './board-route-runner'
import { markEscutaItem, readEscutaInbox } from './escuta-bridge'

async function fileTask(itemId: string): Promise<EscutaItemActionResult> {
  const item = (await readEscutaInbox()).items.find((entry) => entry.id === itemId)
  if (!item) {
    return { ok: false, message: 'O item não está mais aberto na escuta.' }
  }
  const created = await runBoardRoute(
    'todo',
    { title: escutaTaskTitle(item), kind: 'task', notes: escutaTaskNotes(item) },
    {},
    { source: 'ui' }
  )
  const todo = created.ok && isJsonRecord(created.data) ? created.data.todo : null
  const todoId = isJsonRecord(todo) && typeof todo.id === 'string' ? todo.id : null
  if (!todoId) {
    return { ok: false, message: created.ok ? 'A tarefa não foi criada.' : created.message }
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
      if (!isEscutaItemId(itemId) || (action !== 'task' && action !== 'discard')) {
        return { ok: false, message: 'Pedido inválido.' }
      }
      try {
        return action === 'task' ? await fileTask(itemId) : await markEscutaItem(itemId, 'discard')
      } catch (error) {
        return { ok: false, message: String(error).slice(0, 200) }
      }
    }
  )
}
