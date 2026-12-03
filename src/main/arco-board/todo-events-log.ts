// Status history, one JSON line per transition, appended and never rewritten (Arco 3 todo-events.jsonl).
import { join } from 'node:path'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import type { TodoEvent } from '../../shared/arco-board/task-types'
import { OrderedFileAppender, readTextIfPresent } from './board-file-io'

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
      const raw: unknown = JSON.parse(line)
      if (isJsonRecord(raw) && typeof raw.id === 'string' && typeof raw.to === 'string') {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the line is an Arco status event; id and to, the fields every reader keys on, are checked above, and the line is re-encoded field by field on write.
        events.push(raw as TodoEvent)
      }
    } catch {
      // A torn line from a crash mid-append carries nothing worth keeping.
    }
  }
  return events
}

export class TodoEventsLog {
  private readonly appender: OrderedFileAppender

  constructor(readonly dir: string) {
    this.appender = new OrderedFileAppender(this.path, 'status history')
  }

  get path(): string {
    return join(this.dir, TODO_EVENTS_FILE)
  }

  append(events: readonly TodoEvent[]): void {
    if (events.length === 0) {
      return
    }
    // The board already moved; a failed history write is logged, never a reason to fail the edit.
    this.appender.append(events.map(encodeEvent).join(''))
  }

  async readAll(): Promise<TodoEvent[]> {
    await this.appender.idle()
    return parseTodoEvents((await readTextIfPresent(this.path)) ?? '')
  }

  async historyOf(todoId: string): Promise<TodoEvent[]> {
    return (await this.readAll()).filter((event) => event.id === todoId)
  }

  idle(): Promise<void> {
    return this.appender.idle()
  }

  close(): Promise<void> {
    return this.appender.close()
  }
}
