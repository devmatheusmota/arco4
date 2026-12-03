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
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { isScreenSubmitShortcut } from '@/lib/keyboard/screen-submit-shortcut'
import { cn } from '@/lib/class-names'
import {
  ARCO_BOARD_FRONT_AGENTS,
  type ArcoBoardFrontAgent,
  type ArcoBoardOpenFrontRequest
} from '../../../../shared/arco-board/arco-board-ipc-types'
import { tuiAgentDisplayName } from '../../../../shared/agent-launch/catalog/tui-agent-display-names'
import type { BoardProject, TodoItem } from '../../../../shared/arco-board/task-types'
import { arcoFrontPrompt } from './arco-board-front-prompt'
import { ArcoBoardChoice } from './ArcoBoardChoice'

type WorktreeMode = ArcoBoardOpenFrontRequest['worktree']

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  disabled: boolean
}): React.JSX.Element {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <Button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={cn(option.value === value && 'bg-accent ring-1 ring-ring')}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}

/** Agent, worktree and first message for a session started from the task. */
export function ArcoBoardOpenFrontDialog({
  todo,
  projects,
  open,
  onOpenChange,
  onOpenFront
}: {
  todo: TodoItem
  projects: readonly BoardProject[]
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Resolves with a refusal to show, or null once the front is open. */
  onOpenFront: (request: ArcoBoardOpenFrontRequest) => Promise<string | null>
}): React.JSX.Element {
  const t = useTranslate()
  const promptId = React.useId()
  const [agent, setAgent] = React.useState<ArcoBoardFrontAgent>('claude')
  const [worktree, setWorktree] = React.useState<WorktreeMode>('new')
  const [projectId, setProjectId] = React.useState(todo.projectId ?? projects[0]?.id ?? '')
  const [prompt, setPrompt] = React.useState(() => arcoFrontPrompt(todo))
  const [submitting, setSubmitting] = React.useState(false)
  const [problem, setProblem] = React.useState<string | null>(null)
  // Refilled when the dialog opens, not on every edit of the task behind it.
  const wasOpen = React.useRef(open)
  React.useEffect(() => {
    if (open && !wasOpen.current) {
      setPrompt(arcoFrontPrompt(todo))
      setProblem(null)
    }
    wasOpen.current = open
  }, [open, todo])

  const submit = async (): Promise<void> => {
    if (submitting) {
      return
    }
    setSubmitting(true)
    const refusal = await onOpenFront({
      todoId: todo.id,
      agent,
      worktree,
      prompt,
      ...(todo.projectId ? {} : { projectId })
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
          <DialogTitle>{t('arcoBoard.openFront', 'Open a front')}</DialogTitle>
          <DialogDescription className="truncate">{todo.title}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-2xs font-medium text-muted-foreground">
              {t('arcoBoard.frontAgent', 'Agent')}
            </span>
            <Segmented<ArcoBoardFrontAgent>
              label={t('arcoBoard.frontAgent', 'Agent')}
              value={agent}
              options={ARCO_BOARD_FRONT_AGENTS.map((value) => ({
                value,
                label: tuiAgentDisplayName(value) ?? value
              }))}
              onChange={setAgent}
              disabled={submitting}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-2xs font-medium text-muted-foreground">
              {t('arcoBoard.frontWorktree', 'Worktree')}
            </span>
            <Segmented<WorktreeMode>
              label={t('arcoBoard.frontWorktree', 'Worktree')}
              value={worktree}
              options={[
                { value: 'new', label: t('arcoBoard.frontWorktreeNew', 'New worktree') },
                { value: 'none', label: t('arcoBoard.frontWorktreeNone', 'Project folder') }
              ]}
              onChange={setWorktree}
              disabled={submitting}
            />
          </div>
          {todo.projectId ? null : (
            <div className="flex flex-col gap-1.5">
              <span className="text-2xs font-medium text-muted-foreground">
                {t('arcoBoard.field.project', 'Project')}
              </span>
              <ArcoBoardChoice<string>
                value={projectId}
                label={t('arcoBoard.field.project', 'Project')}
                options={projects
                  .filter((entry) => !entry.archived)
                  .map((entry) => ({ value: entry.id, label: entry.name }))}
                onChange={setProjectId}
                className="w-full"
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={promptId} className="text-2xs font-medium text-muted-foreground">
              {t('arcoBoard.frontPrompt', 'First message')}
            </label>
            <Textarea
              id={promptId}
              value={prompt}
              disabled={submitting}
              onChange={(event) => setPrompt(event.target.value)}
              className="max-h-72 min-h-32 font-mono text-xs md:text-xs"
            />
          </div>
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
          <Button
            onClick={() => void submit()}
            disabled={submitting || (!todo.projectId && !projectId)}
          >
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {submitting
              ? t('arcoBoard.openingFront', 'Opening…')
              : t('arcoBoard.openFront', 'Open a front')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
