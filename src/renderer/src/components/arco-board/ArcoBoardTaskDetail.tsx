import React from 'react'
import { ExternalLink, TerminalSquare, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import {
  normalizeTodoKind,
  TODO_KINDS,
  todoKindStatuses,
  todoStatusOf
} from '../../../../shared/arco-board/task-kinds'
import { TODO_PRIORITIES } from '../../../../shared/arco-board/task-normalization'
import type {
  BoardProject,
  TodoItem,
  TodoKind,
  TodoPriority,
  TodoStatus
} from '../../../../shared/arco-board/task-types'
import { arcoAdoLinks } from './arco-board-ado-links'
import { arcoKindLabel, arcoPriorityLabel, arcoStageLabel } from './arco-board-labels'
import { ArcoBoardStageDot } from './ArcoBoardStageDot'
import { ArcoBoardChoice } from './ArcoBoardChoice'
import { ArcoBoardEditableText } from './ArcoBoardEditableText'
import { ArcoBoardNotes } from './ArcoBoardNotes'

/** A route's fields, as `todo/edit` takes them; the page adds `ref`. */
export type ArcoBoardTaskEdit = Record<string, unknown>

const NO_PROJECT = '__none__'

function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3 py-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px]">{children}</div>
    </div>
  )
}

export function ArcoBoardTaskDetail({
  todo,
  projects,
  sessionOpen,
  onFocusSession,
  onClose,
  onEdit,
  actions
}: {
  todo: TodoItem
  projects: readonly BoardProject[]
  /** Whether the task's own pane is open in this window. */
  sessionOpen: boolean
  onFocusSession: () => void
  onClose: () => void
  /** Absent: the detail reads only. Resolves with a refusal to show, or null. */
  onEdit?: (edit: ArcoBoardTaskEdit) => Promise<string | null>
  actions?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [problem, setProblem] = React.useState<string | null>(null)
  React.useEffect(() => setProblem(null), [todo.id])
  const kind = normalizeTodoKind(todo.kind)
  const status = todoStatusOf(todo)
  const project = projects.find((entry) => entry.id === todo.projectId) ?? null
  const links = arcoAdoLinks(todo.adoRef)
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const edit = onEdit
    ? async (change: ArcoBoardTaskEdit): Promise<boolean> => {
        const refusal = await onEdit(change)
        setProblem(refusal)
        return refusal === null
      }
    : undefined

  return (
    <aside
      className="flex min-h-0 w-[400px] shrink-0 flex-col border-l border-border @max-[60rem]/rail-page:w-[320px]"
      aria-label={t('arcoBoard.detailLabel', 'Task details')}
      data-arco-board-detail=""
    >
      <div className="flex items-start gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <ArcoBoardEditableText
            value={todo.title}
            label={t('arcoBoard.editTitle', 'Edit title')}
            maxLength={200}
            onSave={edit ? (title) => edit({ title }) : undefined}
            className="text-[15px] leading-snug font-semibold"
          />
          <div className="mt-1 font-mono text-2xs text-muted-foreground">{todo.id.slice(0, 8)}</div>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-toolbar"
              onClick={onClose}
              aria-label={t('arcoBoard.closeDetail', 'Close details')}
            >
              <X className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {t('arcoBoard.closeDetail', 'Close details')}
          </TooltipContent>
        </Tooltip>
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-4 py-2">
        {actions ? <div className="flex flex-wrap gap-2 py-2">{actions}</div> : null}
        {problem ? (
          <p role="alert" className="py-1 text-xs text-destructive">
            {problem}
          </p>
        ) : null}
        <Field label={t('arcoBoard.field.stage', 'Stage')}>
          {edit ? (
            <ArcoBoardChoice<TodoStatus>
              value={status}
              label={t('arcoBoard.field.stage', 'Stage')}
              options={todoKindStatuses(kind).map((value) => ({
                value,
                label: arcoStageLabel(value),
                leading: <ArcoBoardStageDot status={value} kind={kind} />
              }))}
              onChange={(next) => void edit({ status: next })}
            />
          ) : (
            <span className="flex items-center gap-1.5">
              <ArcoBoardStageDot status={status} kind={kind} />
              {arcoStageLabel(status)}
            </span>
          )}
        </Field>
        <Field label={t('arcoBoard.field.kind', 'Kind')}>
          {edit ? (
            <ArcoBoardChoice<TodoKind>
              value={kind}
              label={t('arcoBoard.field.kind', 'Kind')}
              options={TODO_KINDS.map((value) => ({ value, label: arcoKindLabel(value) }))}
              onChange={(next) => void edit({ kind: next })}
            />
          ) : (
            arcoKindLabel(kind)
          )}
        </Field>
        <Field label={t('arcoBoard.field.priority', 'Priority')}>
          {edit ? (
            <ArcoBoardChoice<TodoPriority>
              value={todo.priority}
              label={t('arcoBoard.field.priority', 'Priority')}
              options={TODO_PRIORITIES.map((value) => ({ value, label: arcoPriorityLabel(value) }))}
              onChange={(next) => void edit({ priority: next })}
            />
          ) : (
            arcoPriorityLabel(todo.priority)
          )}
        </Field>
        <Field label={t('arcoBoard.field.project', 'Project')}>
          {edit ? (
            <ArcoBoardChoice<string>
              value={project?.id ?? NO_PROJECT}
              label={t('arcoBoard.field.project', 'Project')}
              options={[
                { value: NO_PROJECT, label: t('arcoBoard.noProject', 'No project') },
                ...projects
                  .filter((entry) => !entry.archived || entry.id === project?.id)
                  .map((entry) => ({ value: entry.id, label: entry.name }))
              ]}
              onChange={(next) => void edit({ project: next === NO_PROJECT ? '' : next })}
            />
          ) : (
            (project?.name ?? t('arcoBoard.noProject', 'No project'))
          )}
        </Field>
        <Field label={t('arcoBoard.field.tags', 'Tags')}>
          <ArcoBoardEditableText
            value={todo.tags.map((tag) => `#${tag}`).join(' ')}
            placeholder={t('arcoBoard.noTags', 'No tags')}
            label={t('arcoBoard.editTags', 'Edit tags')}
            maxLength={200}
            onSave={
              edit ? (text) => edit({ tags: text.split(/[,#\s]+/).filter(Boolean) }) : undefined
            }
            className="text-[13px] text-muted-foreground"
          />
        </Field>
        {links.length > 0 ? (
          <Field label={t('arcoBoard.field.ado', 'Azure DevOps')}>
            {links.map((link) => (
              <Button
                key={link.key}
                variant="outline"
                size="xs"
                onClick={(event) => openAppHttpLink(link.url, { event })}
                className="font-mono"
              >
                {link.label}
                <ExternalLink className="size-3" />
              </Button>
            ))}
          </Field>
        ) : null}
        <Field label={t('arcoBoard.field.session', 'Session')}>
          {todo.session ? (
            <>
              <span className="flex min-w-0 items-center gap-1.5">
                <TerminalSquare
                  className={
                    sessionOpen ? 'size-3.5 text-agent-working' : 'size-3.5 text-muted-foreground'
                  }
                />
                <span className="truncate">
                  {todo.session.name ?? todo.session.agent ?? todo.session.id.slice(0, 8)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {sessionOpen
                    ? t('arcoBoard.sessionOpen', 'Session open')
                    : t('arcoBoard.sessionGone', 'Session closed')}
                </span>
              </span>
              {sessionOpen ? (
                <Button variant="outline" size="xs" onClick={onFocusSession}>
                  {t('arcoBoard.focusSession', 'Go to session')}
                </Button>
              ) : null}
            </>
          ) : (
            <span className="text-muted-foreground">{t('arcoBoard.noSession', 'None')}</span>
          )}
        </Field>
        <ArcoBoardNotes
          notes={todo.notes ?? ''}
          todoId={todo.id}
          onSave={edit ? (notes) => edit({ notes }) : undefined}
        />
        <div className="py-3 text-2xs text-muted-foreground">
          {todo.completedAt
            ? t('arcoBoard.completedAt', 'Completed {{date}}', {
                date: dates.format(todo.completedAt)
              })
            : t('arcoBoard.createdAt', 'Created {{date}}', { date: dates.format(todo.createdAt) })}
        </div>
      </div>
    </aside>
  )
}
