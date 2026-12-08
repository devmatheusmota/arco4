import React from 'react'
import { cn } from '@/lib/class-names'
import {
  resolveTodoStatusForKind,
  todoHolder,
  todoKindInitialStatus
} from '../../../../shared/arco-board/task-kinds'
import type { TodoKind, TodoStatus } from '../../../../shared/arco-board/task-types'

export type ArcoStageTone = 'working' | 'ready' | 'waiting' | 'idle' | 'done'

/** The kind's own working stage, his move, someone else's move, set aside, done. */
export function arcoStageTone(status: TodoStatus, kind: TodoKind): ArcoStageTone {
  if (status === 'done') {
    return 'done'
  }
  if (status === 'paused') {
    return 'idle'
  }
  if (todoHolder(status) !== 'me') {
    return 'waiting'
  }
  const start = resolveTodoStatusForKind('in_progress', kind)
  return status === start && start !== todoKindInitialStatus(kind) ? 'working' : 'ready'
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
        tone === 'ready' && 'bg-foreground/80',
        tone === 'waiting' && 'bg-callout-note',
        (tone === 'idle' || tone === 'done') && 'bg-muted-foreground/50',
        className
      )}
    />
  )
}
