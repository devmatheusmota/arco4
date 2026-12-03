// Status history, one JSON line per transition, appended and never rewritten (Arco 3 todo-events.jsonl).
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TodoEvent } from '../../shared/arco-board/task-types'

export const TODO_EVENTS_FILE = 'todo-events.jsonl'

export function todoEventKey(event: Pick<TodoEvent, 'id' | 'from' | 'to' | 'at'>): string {
  return `${event.id}|${event.from ?? ''}|${event.to}|${event.at}`
}

function encodeEvent(event: TodoEvent): string {
  return `${JSON.stringify({
    id: event.id,
    from: event.from,
    to: event.to,
    kind: event.kind,
    at: event.at,
    source: event.source
  })}\n`
}

export function parseTodoEvents(text: string): TodoEvent[] {
  const events: TodoEvent[] = []
  for (const rawLine of text.split('\n')) {
    // A crash in Arco 3 left NUL padding in front of a line; the event after it is intact.
    const line = rawLine.replace(/\0/g, '').trim()
    if (!line) {
      continue
    }
    try {
      const raw = JSON.parse(line) as TodoEvent
      if (typeof raw?.id === 'string' && typeof raw.to === 'string') {
        events.push(raw)
      }
    } catch {
      // A torn line from a crash mid-append carries nothing worth keeping.
    }
  }
  return events
}

export class TodoEventsLog {
  constructor(readonly dir: string) {}

  get path(): string {
    return join(this.dir, TODO_EVENTS_FILE)
  }

  append(events: readonly TodoEvent[]): void {
    if (events.length === 0) {
      return
    }
    try {
      appendFileSync(this.path, events.map(encodeEvent).join(''), 'utf8')
    } catch (error) {
      // The board already moved; a lost history line is not a reason to fail the edit.
      console.error('[arco-board] could not append status history:', error)
    }
  }

  readAll(): TodoEvent[] {
    return existsSync(this.path) ? parseTodoEvents(readFileSync(this.path, 'utf8')) : []
  }

  historyOf(todoId: string): TodoEvent[] {
    return this.readAll().filter((event) => event.id === todoId)
  }
}
