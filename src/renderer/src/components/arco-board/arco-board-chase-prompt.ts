import type { TodoItem } from '../../../../shared/arco-board/task-types'
import { arcoAdoLinks } from './arco-board-ado-links'
import { arcoDisplayTitle } from './arco-board-list-model'

/** First message of a chase session: ping-teams, the person, the task, and where to read more. */
export function arcoChasePrompt(
  todo: Pick<TodoItem, 'id' | 'title' | 'person' | 'adoRef'>,
  stage: string,
  since: string
): string {
  const id = todo.id.slice(0, 8)
  const who = todo.person?.trim() || 'a pessoa com quem a tarefa espera (está na nota da tarefa)'
  const lines = [
    `/ping-teams cobrar ${who} sobre "${arcoDisplayTitle(todo.title)}"`,
    '',
    `Tarefa ${id} no Arco, parada em "${stage}" desde ${since}. Contexto: orca todo show ${id}.`
  ]
  const links = arcoAdoLinks(todo.adoRef)
  if (links.length > 0) {
    lines.push(...links.map((link) => `${link.label}: ${link.url}`))
  }
  return lines.join('\n')
}
