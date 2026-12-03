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
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { isScreenSubmitShortcut } from '@/lib/keyboard/screen-submit-shortcut'
import { TODO_KINDS } from '../../../../shared/arco-board/task-kinds'
import {
  TODO_NOTES_MAX_LENGTH,
  TODO_PRIORITIES,
  TODO_TITLE_MAX_LENGTH
} from '../../../../shared/arco-board/task-normalization'
import type { BoardProject, TodoKind, TodoPriority } from '../../../../shared/arco-board/task-types'
import { arcoKindLabel, arcoPriorityLabel } from './arco-board-labels'
import { ArcoBoardChoice } from './ArcoBoardChoice'

const NO_PROJECT = '__none__'

export type ArcoBoardNewTask = {
  title: string
  kind: TodoKind
  priority: TodoPriority
  /** Board project id; empty files the task without one. */
  project: string
  notes: string
}

function FormField({
  label,
  htmlFor,
  children
}: {
  label: string
  htmlFor?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={htmlFor} className="text-2xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  )
}

/** Title, kind, project, priority and notes; the board normalizes them, the form only collects. */
export function ArcoBoardCreateDialog({
  open,
  onOpenChange,
  projects,
  defaultProjectId,
  onCreate
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: readonly BoardProject[]
  defaultProjectId: string | null
  /** Resolves with a refusal to show, or null once created. */
  onCreate: (task: ArcoBoardNewTask) => Promise<string | null>
}): React.JSX.Element {
  const t = useTranslate()
  const titleId = React.useId()
  const notesId = React.useId()
  const [title, setTitle] = React.useState('')
  const [kind, setKind] = React.useState<TodoKind>('general')
  const [priority, setPriority] = React.useState<TodoPriority>('normal')
  const [project, setProject] = React.useState(defaultProjectId ?? NO_PROJECT)
  const [notes, setNotes] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [problem, setProblem] = React.useState<string | null>(null)
  React.useEffect(() => {
    if (open) {
      setTitle('')
      setNotes('')
      setPriority('normal')
      setProject(defaultProjectId ?? NO_PROJECT)
      setProblem(null)
    }
  }, [open, defaultProjectId])

  const submit = async (): Promise<void> => {
    if (!title.trim() || submitting) {
      return
    }
    setSubmitting(true)
    const refusal = await onCreate({
      title,
      kind,
      priority,
      project: project === NO_PROJECT ? '' : project,
      notes
    })
    setSubmitting(false)
    setProblem(refusal)
    if (refusal === null) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent
        className="sm:max-w-lg"
        onKeyDown={(event) => {
          if (isScreenSubmitShortcut(event)) {
            event.preventDefault()
            void submit()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('arcoBoard.newTask', 'New task')}</DialogTitle>
          <DialogDescription>
            {t('arcoBoard.newTaskDescription', 'Adds a task to the Arco board.')}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <FormField label={t('arcoBoard.field.title', 'Title')} htmlFor={titleId}>
            <Input
              id={titleId}
              autoFocus
              value={title}
              maxLength={TODO_TITLE_MAX_LENGTH}
              placeholder={t('arcoBoard.titlePlaceholder', '[TASK] What needs doing')}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void submit()
                }
              }}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label={t('arcoBoard.field.kind', 'Kind')}>
              <ArcoBoardChoice<TodoKind>
                value={kind}
                label={t('arcoBoard.field.kind', 'Kind')}
                options={TODO_KINDS.map((value) => ({ value, label: arcoKindLabel(value) }))}
                onChange={setKind}
                className="w-full"
              />
            </FormField>
            <FormField label={t('arcoBoard.field.project', 'Project')}>
              <ArcoBoardChoice<string>
                value={project}
                label={t('arcoBoard.field.project', 'Project')}
                options={[
                  { value: NO_PROJECT, label: t('arcoBoard.noProject', 'No project') },
                  ...projects
                    .filter((entry) => !entry.archived)
                    .map((entry) => ({ value: entry.id, label: entry.name }))
                ]}
                onChange={setProject}
                className="w-full"
              />
            </FormField>
            <FormField label={t('arcoBoard.field.priority', 'Priority')}>
              <ArcoBoardChoice<TodoPriority>
                value={priority}
                label={t('arcoBoard.field.priority', 'Priority')}
                options={TODO_PRIORITIES.map((value) => ({
                  value,
                  label: arcoPriorityLabel(value)
                }))}
                onChange={setPriority}
                className="w-full"
              />
            </FormField>
          </div>
          <FormField label={t('arcoBoard.field.notes', 'Notes')} htmlFor={notesId}>
            <Textarea
              id={notesId}
              value={notes}
              maxLength={TODO_NOTES_MAX_LENGTH}
              placeholder={t(
                'arcoBoard.notesPlaceholder',
                'Context, acceptance criteria, links. The agent reads this too.'
              )}
              onChange={(event) => setNotes(event.target.value)}
              className="min-h-28 text-[13px] md:text-[13px]"
            />
          </FormField>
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
          <Button onClick={() => void submit()} disabled={!title.trim() || submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {t('arcoBoard.createTask', 'Create task')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
