import React from 'react'
import { CornerDownRight, CornerLeftUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import { ArcoBoardDetailField as Field } from './ArcoBoardDetailField'

/** The task a child front came from and the children opened from this one, each one click away. */
export function ArcoBoardTaskFamily({
  todo,
  todos,
  onSelect
}: {
  todo: TodoItem
  todos: readonly TodoItem[]
  onSelect: (todoId: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const mother = todo.parentId ? (todos.find((entry) => entry.id === todo.parentId) ?? null) : null
  const children = todos.filter((entry) => entry.parentId === todo.id)
  if (!mother && children.length === 0) {
    return null
  }
  const link = (entry: TodoItem, icon: React.ReactNode) => (
    <Button
      key={entry.id}
      variant="outline"
      size="xs"
      className="max-w-full"
      onClick={() => onSelect(entry.id)}
    >
      {icon}
      <span className="truncate">{entry.title}</span>
    </Button>
  )
  return (
    <>
      {mother ? (
        <Field label={t('arcoBoard.field.mother', 'Mother task')}>
          {link(mother, <CornerLeftUp className="size-3" />)}
        </Field>
      ) : null}
      {children.length > 0 ? (
        <Field label={t('arcoBoard.field.children', 'Child fronts')}>
          {children.map((child) => link(child, <CornerDownRight className="size-3" />))}
        </Field>
      ) : null}
    </>
  )
}
