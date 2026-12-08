import React from 'react'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { isScreenSubmitShortcut } from '@/lib/keyboard/screen-submit-shortcut'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import { arcoDisplayTitle } from './arco-board-list-model'

export type ArcoChaseMode = 'write' | 'recorded'

/** "Chase": a session that writes the message through ping-teams, or a record that he already did. */
export function ArcoBoardChaseDialog({
  todo,
  nextChase,
  open,
  onOpenChange,
  onChase
}: {
  todo: TodoItem
  /** The next chase date, as he reads it (`11/12`). */
  nextChase: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Resolves with a refusal to show, or null once done. */
  onChase: (mode: ArcoChaseMode) => Promise<string | null>
}): React.JSX.Element {
  const t = useTranslate()
  const [mode, setMode] = React.useState<ArcoChaseMode>('write')
  const [submitting, setSubmitting] = React.useState(false)
  const [problem, setProblem] = React.useState<string | null>(null)
  const person = todo.person?.trim() || t('arcoBoard.chasePersonless', 'the person')

  const submit = async (): Promise<void> => {
    if (submitting) {
      return
    }
    setSubmitting(true)
    const refusal = await onChase(mode)
    setSubmitting(false)
    setProblem(refusal)
    if (refusal === null) {
      onOpenChange(false)
    }
  }

  const options: { value: ArcoChaseMode; label: string }[] = [
    { value: 'write', label: t('arcoBoard.chaseWrite', 'Write the chase') },
    { value: 'recorded', label: t('arcoBoard.chaseDone', 'Already chased') }
  ]
  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent
        className="sm:max-w-md"
        onKeyDown={(event) => {
          if (isScreenSubmitShortcut(event)) {
            event.preventDefault()
            void submit()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {todo.person
              ? t('arcoBoard.chaseTitle', 'Chase {{person}}', { person })
              : t('arcoBoard.chase', 'Chase')}
          </DialogTitle>
          <DialogDescription>
            <span className="block truncate">{arcoDisplayTitle(todo.title)}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div
            role="radiogroup"
            aria-label={t('arcoBoard.chaseHow', 'How to chase')}
            className="flex flex-wrap gap-1.5"
          >
            {options.map((option) => (
              <Button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={option.value === mode}
                variant={option.value === mode ? 'secondary' : 'outline'}
                size="sm"
                disabled={submitting}
                onClick={() => setMode(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {mode === 'write'
              ? t(
                  'arcoBoard.chaseWriteHelp',
                  'Opens a session with ping-teams for {{person}}, about this task. The message waits for your ok before it goes. The task goes back to Waiting, next chase on {{date}}.',
                  { person, date: nextChase }
                )
              : t(
                  'arcoBoard.chaseDoneHelp',
                  'Only records that you chased. The task goes back to Waiting, next chase on {{date}}.',
                  { date: nextChase }
                )}
          </p>
          {problem ? (
            <p role="alert" className="text-xs text-destructive">
              {problem}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            {t('arcoBoard.cancel', 'Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {mode === 'write'
              ? t('arcoBoard.chaseWriteConfirm', 'Write')
              : t('arcoBoard.chaseDoneConfirm', 'Record')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
