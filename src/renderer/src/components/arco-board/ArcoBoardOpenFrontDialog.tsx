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
import {
  ARCO_BOARD_FRONT_AGENTS,
  type ArcoBoardFrontAgent,
  type ArcoBoardOpenFrontRequest
} from '../../../../shared/arco-board/arco-board-ipc-types'
import { tuiAgentDisplayName } from '../../../../shared/agent-launch/catalog/tui-agent-display-names'
import type { BoardProject, TodoItem } from '../../../../shared/arco-board/task-types'
import { arcoFrontPrompt } from './arco-board-front-prompt'
import { arcoTaskSubject } from './arco-board-list-model'
import { ArcoBoardChoice } from './ArcoBoardChoice'
import { confirmOnEnter } from './textarea-enter-confirm'

type WorktreeMode = ArcoBoardOpenFrontRequest['worktree']
type StartMode = 'front' | 'working'
/** The project choice that opens in his home folder: a tab there, no worktree. */
const HOME = '~'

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
          variant={option.value === value ? 'secondary' : 'outline'}
          size="sm"
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}

/**
 * Agent, worktree and first message for a session started from the task. A task without a project
 * opens in his home folder unless he picks one, and stays without a project; from "Start", it can
 * also just move to working, with nothing opened.
 */
export function ArcoBoardOpenFrontDialog({
  todo,
  projects,
  open,
  onOpenChange,
  onOpenFront,
  onMarkWorking
}: {
  todo: TodoItem
  projects: readonly BoardProject[]
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Resolves with a refusal to show, or null once the front is open. */
  onOpenFront: (request: ArcoBoardOpenFrontRequest) => Promise<string | null>
  /** Offers "only mark as working" (a call, a meeting, an email); resolves like onOpenFront. */
  onMarkWorking?: () => Promise<string | null>
}): React.JSX.Element {
  const t = useTranslate()
  const promptId = React.useId()
  const [mode, setMode] = React.useState<StartMode>('front')
  const [agent, setAgent] = React.useState<ArcoBoardFrontAgent>('claude')
  const [worktree, setWorktree] = React.useState<WorktreeMode>('new')
  const [projectId, setProjectId] = React.useState(todo.projectId ?? HOME)
  const [prompt, setPrompt] = React.useState(() => arcoFrontPrompt(todo))
  const [submitting, setSubmitting] = React.useState(false)
  // The page remounts the dialog on every open: the prompt comes from the task as it is then.
  const [problem, setProblem] = React.useState<string | null>(null)
  const atHome = !todo.projectId && projectId === HOME
  const onlyMark = Boolean(onMarkWorking) && mode === 'working'

  const submit = async (): Promise<void> => {
    if (submitting) {
      return
    }
    setSubmitting(true)
    const refusal =
      onlyMark && onMarkWorking
        ? await onMarkWorking()
        : await onOpenFront({
            todoId: todo.id,
            agent,
            worktree: atHome ? 'none' : worktree,
            prompt,
            ...(todo.projectId ? {} : atHome ? { home: true } : { projectId })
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
          <DialogTitle>
            {onMarkWorking
              ? t('arcoBoard.start', 'Start')
              : t('arcoBoard.openFront', 'Open a front')}
          </DialogTitle>
          <DialogDescription>
            <span className="block truncate">{arcoTaskSubject(todo)}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {onMarkWorking ? (
            <Segmented<StartMode>
              label={t('arcoBoard.startHow', 'How to start')}
              value={mode}
              options={[
                { value: 'front', label: t('arcoBoard.openFront', 'Open a front') },
                { value: 'working', label: t('arcoBoard.markWorking', 'Only mark as working') }
              ]}
              onChange={setMode}
              disabled={submitting}
            />
          ) : null}
          {onlyMark ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'arcoBoard.markWorkingHelp',
                'Nothing opens: the task is marked as in progress. For a call, a meeting, an email.'
              )}
            </p>
          ) : (
            <>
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
              {atHome ? null : (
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
              )}
              {todo.projectId ? null : (
                <div className="flex flex-col gap-1.5">
                  <span className="text-2xs font-medium text-muted-foreground">
                    {t('arcoBoard.frontWhere', 'Where the front opens')}
                  </span>
                  <ArcoBoardChoice<string>
                    value={projectId}
                    label={t('arcoBoard.frontWhere', 'Where the front opens')}
                    options={[
                      { value: HOME, label: t('arcoBoard.homeFolder', 'Home folder (~)') },
                      ...projects
                        .filter((entry) => !entry.archived)
                        .map((entry) => ({ value: entry.id, label: entry.name }))
                    ]}
                    onChange={setProjectId}
                    className="w-full"
                  />
                  <span className="text-2xs text-muted-foreground">
                    {t(
                      'arcoBoard.frontWhereHelp',
                      'The task stays without a project; the front is tied to it and shows on its row.'
                    )}
                  </span>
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
                  onKeyDown={(event) => confirmOnEnter(event, () => void submit())}
                  variant="code"
                  className="max-h-72 min-h-32"
                />
              </div>
            </>
          )}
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
            {onlyMark
              ? t('arcoBoard.markWorkingConfirm', 'Mark as working')
              : submitting
                ? t('arcoBoard.openingFront', 'Opening…')
                : t('arcoBoard.openFront', 'Open a front')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
