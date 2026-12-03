import type { TodoItem } from '../../../../shared/arco-board/task-types'

/** Arco 3's first message for a task session: the title, the tags, then the notes. */
export function arcoFrontPrompt(todo: Pick<TodoItem, 'title' | 'tags' | 'notes'>): string {
  const lines = [`Task: ${todo.title.trim()}`]
  if (todo.tags.length > 0) {
    lines.push(`Tags: ${todo.tags.map((tag) => `#${tag}`).join(' ')}`)
  }
  const notes = todo.notes?.trim()
  if (notes) {
    lines.push('', notes)
  }
  return lines.join('\n')
}
