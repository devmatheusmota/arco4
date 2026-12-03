import React from 'react'
import { cn } from '@/lib/class-names'
import {
  resolveTodoStatusForKind,
  todoHolder,
  todoKindInitialStatus
} from '../../../../shared/arco-board/task-kinds'
import type { TodoKind, TodoStatus } from '../../../../shared/arco-board/task-types'

export type ArcoStageTone = 'working' | 'waiting' | 'idle' | 'done'

/** Arco 3's four tones: the kind's own working stage, someone else's move, the rest, done. */
export function arcoStageTone(status: TodoStatus, kind: TodoKind): ArcoStageTone {
  if (status === 'done') {
    return 'done'
  }
  if (todoHolder(status) !== 'me') {
    return 'waiting'
  }
  const start = resolveTodoStatusForKind('in_progress', kind)
  return status === start && start !== todoKindInitialStatus(kind) ? 'working' : 'idle'
}

export function ArcoBoardStageDot({
  status,
  kind,
  className
}: {
  status: TodoStatus
  kind: TodoKind
  className?: string
}): React.JSX.Element {
  const tone = arcoStageTone(status, kind)
  return (
    <span
      aria-hidden
      data-tone={tone}
      className={cn(
        'size-1.5 shrink-0 rounded-full',
        tone === 'working' && 'bg-agent-working',
        tone === 'waiting' && 'bg-callout-note',
        (tone === 'idle' || tone === 'done') && 'bg-muted-foreground/50',
        className
      )}
    />
  )
}
