import React from 'react'
import { AlertTriangle, Check, CheckCheck, Circle, Clock, MessageSquare, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  ArcoAdoPullRequestReview,
  ArcoAdoReviewer,
  ArcoAdoThread,
  ArcoAdoVote
} from '../../../../../shared/arco-board/ado-pull-request-review'

const THREADS_SHOWN = 3

const VOTE_ICON: Record<ArcoAdoVote, { icon: typeof Check; className: string }> = {
  approved: { icon: CheckCheck, className: 'text-status-success' },
  'approved-with-suggestions': { icon: Check, className: 'text-status-success' },
  none: { icon: Circle, className: 'text-muted-foreground' },
  'waiting-for-author': { icon: Clock, className: 'text-status-warning-text' },
  rejected: { icon: X, className: 'text-destructive' }
}

function useVoteLabel(): (vote: ArcoAdoVote) => string {
  const t = useTranslate()
  return (vote) =>
    ({
      approved: t('arcoBoard.adoVoteApproved', 'Approved'),
      'approved-with-suggestions': t(
        'arcoBoard.adoVoteApprovedWithSuggestions',
        'Approved with suggestions'
      ),
      none: t('arcoBoard.adoVoteNone', 'No vote'),
      'waiting-for-author': t('arcoBoard.adoVoteWaiting', 'Waiting for author'),
      rejected: t('arcoBoard.adoVoteRejected', 'Rejected')
    })[vote]
}

function ReviewerChip({ reviewer }: { reviewer: ArcoAdoReviewer }): React.JSX.Element {
  const t = useTranslate()
  const voteLabel = useVoteLabel()
  const { icon: Icon, className } = VOTE_ICON[reviewer.vote]
  const required = reviewer.required ? t('arcoBoard.adoReviewerRequired', 'required') : null
  return (
    <span
      className="flex min-w-0 max-w-full items-center gap-1"
      title={[reviewer.name, voteLabel(reviewer.vote), required].filter(Boolean).join(' · ')}
    >
      <Icon className={cn('size-3 shrink-0', className)} aria-hidden />
      <span className={cn('min-w-0 truncate', reviewer.group && 'italic')}>{reviewer.name}</span>
      {required ? <span className="shrink-0 font-medium text-foreground">*</span> : null}
      <span className="sr-only">
        {voteLabel(reviewer.vote)}
        {required ? `, ${required}` : ''}
      </span>
    </span>
  )
}

function ThreadRow({
  thread,
  onOpenUrl
}: {
  thread: ArcoAdoThread
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const place = thread.filePath
    ? `${thread.filePath.split('/').at(-1)}${thread.line === null ? '' : `:${thread.line}`}`
    : null
  return (
    <a
      href={thread.url}
      target="_blank"
      rel="noreferrer"
      title={thread.text}
      className="flex min-w-0 flex-col rounded-sm text-2xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      onClick={(event) => {
        event.preventDefault()
        onOpenUrl(thread.url)
      }}
    >
      <span className="flex min-w-0 items-center gap-1">
        <span className="shrink-0 font-medium text-foreground">{thread.author}</span>
        {place ? <span className="min-w-0 truncate font-mono">{place}</span> : null}
        {thread.comments > 1 ? <span className="shrink-0">+{thread.comments - 1}</span> : null}
      </span>
      <span className="truncate">{thread.text}</span>
    </a>
  )
}

/** Under the front's PR: who reviews it and how each voted, a missing required reviewer, and the
 *  threads still open, each opening in the browser. */
export function FrontPullRequestReview({
  review,
  onOpenUrl
}: {
  review: ArcoAdoPullRequestReview
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const people = review.reviewers.filter((reviewer) => !reviewer.group)
  const groups = review.reviewers.filter((reviewer) => reviewer.group)
  const threads = review.openThreads
  return (
    <div className="ml-5.5 flex min-w-0 flex-col gap-1" data-front-context-row="pr-review">
      {review.reviewers.length > 0 ? (
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-2xs text-muted-foreground">
          {[...people, ...groups].map((reviewer) => (
            <ReviewerChip key={reviewer.id} reviewer={reviewer} />
          ))}
        </div>
      ) : null}
      {review.state === 'active' && review.missingRequiredReviewer ? (
        <div className="flex items-center gap-1 text-2xs text-status-warning-text">
          <AlertTriangle className="size-3 shrink-0" aria-hidden />
          <span>{t('arcoBoard.adoNoRequiredReviewer', 'No required person reviewer')}</span>
        </div>
      ) : null}
      {threads.length > 0 ? (
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-1 text-2xs text-muted-foreground">
            <MessageSquare className="size-3 shrink-0" aria-hidden />
            <span>
              {t('arcoBoard.adoOpenThreads', 'Open threads: {{count}}', { count: threads.length })}
            </span>
          </div>
          {threads.slice(0, THREADS_SHOWN).map((thread) => (
            <ThreadRow key={thread.id} thread={thread} onOpenUrl={onOpenUrl} />
          ))}
          {threads.length > THREADS_SHOWN ? (
            <button
              type="button"
              className="w-fit rounded-sm text-2xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onOpenUrl(review.url)}
            >
              {t('arcoBoard.adoMoreThreads', 'More in the PR: {{count}}', {
                count: threads.length - THREADS_SHOWN
              })}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
