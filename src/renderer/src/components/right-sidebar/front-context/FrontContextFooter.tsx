import React from 'react'
import { ListTodo } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { cn } from '@/lib/class-names'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { arcoKindLabel, arcoStageLabel } from '@/components/arco-board/arco-board-labels'
import { ArcoBoardStageDot } from '@/components/arco-board/ArcoBoardStageDot'
import { ReviewIcon } from '@/components/sidebar/workspace-card/review/worktree-review-presentation'
import { ReviewChecksIndicator } from '@/components/sidebar/workspace-card/metadata/WorktreeCardMetadataStatusBadges'
import { getTaskPageGitHubWorkItemStateLabel } from '@/components/task-page/github/listing/task-page-github-work-item-status'
import { normalizeTodoKind, todoStatusOf } from '../../../../../shared/arco-board/task-kinds'
import type { TodoItem } from '../../../../../shared/arco-board/task-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import {
  frontPullRequestLabel,
  type FrontContext,
  type FrontPullRequest
} from './front-context-selection'
import { useFrontContext } from './use-front-context'

const LINK_CLASS =
  'rounded-sm text-left text-xs font-medium leading-snug text-foreground underline decoration-muted-foreground/50 underline-offset-2 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring'

function FrontTaskRow({
  task,
  onOpenTask
}: {
  task: TodoItem
  onOpenTask: (taskId: string) => void
}): React.JSX.Element {
  const kind = normalizeTodoKind(task.kind)
  const status = todoStatusOf(task)
  return (
    <div className="flex min-w-0 items-start gap-2" data-front-context-task="">
      <ListTodo className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          className={cn('block w-full', LINK_CLASS)}
          onClick={() => onOpenTask(task.id)}
        >
          <span className="line-clamp-2">{task.title}</span>
        </button>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground">
          <ArcoBoardStageDot status={status} kind={kind} />
          <span className="truncate">
            {arcoKindLabel(kind)} · {arcoStageLabel(status)}
          </span>
        </div>
      </div>
    </div>
  )
}

function FrontPullRequestRow({
  pullRequest,
  onOpenPullRequest
}: {
  pullRequest: FrontPullRequest
  onOpenPullRequest: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = frontPullRequestLabel(pullRequest)
  const { url, repository, state, title } = pullRequest
  const name = (
    <>
      <span className="shrink-0">{label}</span>
      {repository ? (
        <>
          <span aria-hidden className="shrink-0 text-muted-foreground">
            ·
          </span>
          <span className="min-w-0 truncate">{repository}</span>
        </>
      ) : null}
    </>
  )
  return (
    <div className="flex min-w-0 items-start gap-2" data-front-context-pr="">
      <span className="mt-0.5 flex w-3.5 shrink-0 items-center">
        <ReviewIcon
          review={{
            provider: pullRequest.provider,
            state: state ?? undefined,
            status: pullRequest.status,
            checksSummary: pullRequest.checksSummary
          }}
          className="size-3.5"
          showChecks={false}
        />
      </span>
      <div className="min-w-0 flex-1">
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className={cn('flex min-w-0 items-center gap-1', LINK_CLASS)}
            aria-label={t('arcoBoard.frontPrOpen', 'Open {{label}} in the browser', { label })}
            onClick={(event) => {
              event.preventDefault()
              onOpenPullRequest(url)
            }}
          >
            {name}
          </a>
        ) : (
          <div className="flex min-w-0 items-center gap-1 text-xs font-medium leading-snug">
            {name}
          </div>
        )}
        {state ? (
          <div className="mt-0.5 flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
            <span className="shrink-0">
              {getTaskPageGitHubWorkItemStateLabel({ type: 'pr', state }, t)}
            </span>
            {pullRequest.status ? (
              <ReviewChecksIndicator
                status={pullRequest.status}
                checksSummary={pullRequest.checksSummary}
              />
            ) : null}
            {title ? (
              <>
                <span aria-hidden className="shrink-0">
                  ·
                </span>
                <span className="min-w-0 truncate">{title}</span>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** The front's board task and PR, pinned under the file tree; nothing when it has neither. */
export function FrontContextSection({
  context,
  onOpenTask,
  onOpenPullRequest
}: {
  context: FrontContext | null
  onOpenTask: (taskId: string) => void
  onOpenPullRequest: (url: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!context) {
    return null
  }
  return (
    <section
      data-front-context=""
      aria-label={t('arcoBoard.frontContext', 'Task and PR of this front')}
      className="flex shrink-0 flex-col gap-2 border-t border-border px-3 py-2"
    >
      {context.task ? <FrontTaskRow task={context.task} onOpenTask={onOpenTask} /> : null}
      {context.pullRequest ? (
        <FrontPullRequestRow
          pullRequest={context.pullRequest}
          onOpenPullRequest={onOpenPullRequest}
        />
      ) : null}
    </section>
  )
}

const openTask = (taskId: string): void =>
  useAppStore.getState().openTaskPage({ arcoBoard: true, arcoBoardTaskId: taskId })

export function FrontContextFooter({
  worktree,
  repo
}: {
  worktree: Worktree
  repo: Repo | undefined
}): React.JSX.Element | null {
  const context = useFrontContext(worktree, repo)
  const openPullRequest = React.useCallback(
    // The system browser holds the Azure DevOps sign-in; the workspace browser has none.
    (url: string) => {
      openAppHttpLink(url, { worktreeId: worktree.id, destination: 'system' })
    },
    [worktree.id]
  )
  return (
    <FrontContextSection
      context={context}
      onOpenTask={openTask}
      onOpenPullRequest={openPullRequest}
    />
  )
}
