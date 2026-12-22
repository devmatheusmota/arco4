import React from 'react'
import { ListTodo, SquareKanban } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { cn } from '@/lib/class-names'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { arcoKindLabel, arcoStageLabel } from '@/components/arco-board/arco-board-labels'
import { ArcoBoardStageDot } from '@/components/arco-board/ArcoBoardStageDot'
import { ReviewIcon } from '@/components/github/review-status-icon'
import { ReviewChecksIndicator } from '@/components/sidebar/workspace-card/metadata/WorktreeCardMetadataStatusBadges'
import { getTaskPageGitHubWorkItemStateLabel } from '@/components/task-page/github/listing/task-page-github-work-item-status'
import { normalizeTodoKind, todoStatusOf } from '../../../../../shared/arco-board/task-kinds'
import type { ArcoAdoPullRequestReview } from '../../../../../shared/arco-board/ado-pull-request-review'
import type { TodoItem } from '../../../../../shared/arco-board/task-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import {
  frontPullRequestLabel,
  type FrontContext,
  type FrontPullRequest,
  type FrontWorkItem
} from './front-context-selection'
import { useFrontContext } from './use-front-context'
import { useAdoPullRequestReview } from './use-ado-pull-request-review'
import { useFrontApprovals } from '@/components/arco-board/use-arco-board-snapshot'
import { ArcoApprovalCard } from '@/components/arco-board/ArcoApprovalQueue'
import { FrontPullRequestReview } from './FrontPullRequestReview'

const LINK_CLASS =
  'rounded-sm text-left text-xs font-medium leading-snug text-foreground underline decoration-muted-foreground/50 underline-offset-2 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring'

function MetaSeparator(): React.JSX.Element {
  return (
    <span aria-hidden className="shrink-0">
      ·
    </span>
  )
}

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
    <div className="flex min-w-0 items-start gap-2" data-front-context-row="task">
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

/** A row that opens an Azure DevOps (or other host) page in the system browser. */
function FrontLinkRow({
  row,
  icon,
  label,
  name,
  url,
  meta,
  onOpenUrl
}: {
  row: 'work-item' | 'pr'
  icon: React.ReactNode
  label: string
  name: React.ReactNode
  url: string | null
  meta: React.ReactNode
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex min-w-0 items-start gap-2" data-front-context-row={row}>
      <span className="mt-0.5 flex w-3.5 shrink-0 items-center">{icon}</span>
      <div className="min-w-0 flex-1">
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className={cn('flex min-w-0 items-center gap-1', LINK_CLASS)}
            aria-label={t('arcoBoard.frontOpenInBrowser', 'Open {{label}} in the browser', {
              label
            })}
            onClick={(event) => {
              event.preventDefault()
              onOpenUrl(url)
            }}
          >
            {name}
          </a>
        ) : (
          <div className="flex min-w-0 items-center gap-1 text-xs font-medium leading-snug">
            {name}
          </div>
        )}
        {meta ? (
          <div className="mt-0.5 flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
            {meta}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function FrontWorkItemRow({
  workItem,
  onOpenUrl
}: {
  workItem: FrontWorkItem
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  // The board stores only the id; the type is known once Azure DevOps answers.
  const label = `${workItem.type ?? t('arcoBoard.frontWorkItem', 'Work item')} #${workItem.id}`
  return (
    <FrontLinkRow
      row="work-item"
      icon={<SquareKanban className="size-3.5 text-muted-foreground" aria-hidden />}
      label={label}
      name={<span className="min-w-0 truncate">{label}</span>}
      url={workItem.url}
      meta={
        workItem.title ? (
          <>
            {workItem.state ? (
              <>
                <span className="shrink-0">{workItem.state}</span>
                <MetaSeparator />
              </>
            ) : null}
            <span className="min-w-0 truncate">{workItem.title}</span>
          </>
        ) : null
      }
      onOpenUrl={onOpenUrl}
    />
  )
}

function FrontPullRequestRow({
  pullRequest,
  onOpenUrl
}: {
  pullRequest: FrontPullRequest
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = frontPullRequestLabel(pullRequest)
  const { url, repository, state, title } = pullRequest
  return (
    <FrontLinkRow
      row="pr"
      icon={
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
      }
      label={label}
      name={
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
      }
      url={url}
      meta={
        state ? (
          <>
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
                <MetaSeparator />
                <span className="min-w-0 truncate">{title}</span>
              </>
            ) : null}
          </>
        ) : null
      }
      onOpenUrl={onOpenUrl}
    />
  )
}

/** The front's board task, work item and PR, pinned under the file tree; each only with data. */
export function FrontContextSection({
  context,
  review,
  onOpenTask,
  onOpenUrl
}: {
  context: FrontContext | null
  /** The Azure DevOps PR's reviewers and open threads, once main has read them. */
  review?: ArcoAdoPullRequestReview | null
  onOpenTask: (taskId: string) => void
  onOpenUrl: (url: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!context) {
    return null
  }
  return (
    <section
      data-front-context=""
      aria-label={t('arcoBoard.frontContext', 'Task, work item and PR of this front')}
      className="flex shrink-0 flex-col gap-2 border-t border-border px-3 py-2"
    >
      {context.task ? <FrontTaskRow task={context.task} onOpenTask={onOpenTask} /> : null}
      {context.workItem ? (
        <FrontWorkItemRow workItem={context.workItem} onOpenUrl={onOpenUrl} />
      ) : null}
      {context.pullRequest ? (
        <FrontPullRequestRow pullRequest={context.pullRequest} onOpenUrl={onOpenUrl} />
      ) : null}
      {context.pullRequest && review ? (
        <FrontPullRequestReview review={review} onOpenUrl={onOpenUrl} />
      ) : null}
    </section>
  )
}

const openTask = (taskId: string): void =>
  appStoreActions.openTaskPage({ arcoBoard: true, arcoBoardTaskId: taskId })

export function FrontContextFooter({
  worktree,
  repo
}: {
  worktree: Worktree
  repo: Repo | undefined
}): React.JSX.Element | null {
  const context = useFrontContext(worktree, repo)
  const review = useAdoPullRequestReview(context?.pullRequest?.adoRef ?? null)
  const tabId =
    useAppStoreEntry('activeTabIdByWorktree', worktree.isMainWorktree ? worktree.id : null) ?? null
  const approvals = useFrontApprovals(worktree.id, tabId)
  const openUrl = React.useCallback(
    // The system browser holds the Azure DevOps sign-in; the workspace browser has none.
    (url: string) => {
      openAppHttpLink(url, { worktreeId: worktree.id, destination: 'system' })
    },
    [worktree.id]
  )
  return (
    <>
      {approvals.length > 0 ? (
        <div className="flex shrink-0 flex-col gap-2 border-t border-border px-3 py-2">
          {approvals.map((request) => (
            <ArcoApprovalCard key={request.id} request={request} compact />
          ))}
        </div>
      ) : null}
      <FrontContextSection
        context={context}
        review={review}
        onOpenTask={openTask}
        onOpenUrl={openUrl}
      />
    </>
  )
}
