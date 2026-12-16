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
import { NativeChatImageAttachmentPreview } from '@/components/native-chat/attachments/chips/NativeChatImageAttachmentPreview'
import { useFeedbackImageDrop } from '@/components/sidebar/sidebar-feedback/use-feedback-image-drop'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import { arcoDisplayTitle } from './arco-board-list-model'
import { confirmOnEnter } from './textarea-enter-confirm'
import { useContestPrints } from './use-contest-prints'

const REASON_MAX_LENGTH = 2000

/** "Contest": a session that checks the task against its sources and fixes the board if it is wrong. */
export function ArcoBoardContestDialog({
  todo,
  open,
  onOpenChange,
  onContest
}: {
  todo: TodoItem
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Resolves with a refusal to show, or null once the session is open. */
  onContest: (reason: string, prints: readonly string[]) => Promise<string | null>
}): React.JSX.Element {
  const t = useTranslate()
  const reasonId = React.useId()
  const [reason, setReason] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [problem, setProblem] = React.useState<string | null>(null)
  const { prints, printPaths, saving, addPrints, handlePaste, removePrint } = useContestPrints()
  const { isDragActive, contentRef, dragHandlers } = useFeedbackImageDrop(open, addPrints)

  const submit = async (): Promise<void> => {
    if (submitting || saving) {
      return
    }
    setSubmitting(true)
    const refusal = await onContest(reason, printPaths)
    setSubmitting(false)
    setProblem(refusal)
    if (refusal === null) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent
        ref={contentRef}
        className="sm:max-w-md"
        // Paste a print anywhere in the dialog, caret in the reason or not.
        onPaste={handlePaste}
        {...dragHandlers}
        onKeyDown={(event) => {
          if (isScreenSubmitShortcut(event)) {
            event.preventDefault()
            void submit()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('arcoBoard.contestTitle', 'Contest this task')}</DialogTitle>
          <DialogDescription>
            <span className="block truncate">{arcoDisplayTitle(todo.title)}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={reasonId} className="text-2xs font-medium text-muted-foreground">
              {t('arcoBoard.contestReason', 'What looks wrong (optional)')}
            </label>
            <Textarea
              id={reasonId}
              value={reason}
              maxLength={REASON_MAX_LENGTH}
              disabled={submitting}
              placeholder={t('arcoBoard.contestReasonPlaceholder', 'I already reviewed this PR')}
              onChange={(event) => setReason(event.target.value)}
              onKeyDown={(event) => confirmOnEnter(event, () => void submit())}
              className="min-h-20"
            />
            <p
              className={cn(
                'text-2xs',
                isDragActive ? 'font-medium text-foreground' : 'text-muted-foreground'
              )}
            >
              {isDragActive
                ? t('arcoBoard.contestPrintDrop', 'Drop to attach it.')
                : t('arcoBoard.contestPrintHint', 'Paste or drop a screenshot to show it.')}
            </p>
            {prints.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1.5 pr-1.5">
                {prints.map((print) => (
                  <NativeChatImageAttachmentPreview
                    key={print.id}
                    attachment={print}
                    onRemove={submitting ? undefined : removePrint}
                  />
                ))}
              </div>
            ) : null}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t(
              'arcoBoard.contestHelp',
              'Opens a session that checks the task against Azure DevOps, Teams and git, and says whether it is right and why it is here. If it is wrong, the session fixes it on the board. The result goes to the task’s notes; nobody gets a message.'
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
          <Button onClick={() => void submit()} disabled={submitting || saving}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {t('arcoBoard.contest', 'Contest')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
