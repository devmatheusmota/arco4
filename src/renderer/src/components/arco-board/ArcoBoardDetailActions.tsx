import React from 'react'
import { CircleCheckBig, MessageCircleQuestion, Play, TerminalSquare } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

/** The detail's buttons: go to the open front and conclude it, or open one; contest the task. */
export function ArcoBoardDetailActions({
  todoId,
  sessionOpen,
  onGoToFront,
  onOpenFront,
  onContest
}: {
  todoId: string
  sessionOpen: boolean
  onGoToFront: () => void
  onOpenFront: () => void
  onContest: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const concludeFront = async (): Promise<void> => {
    const api = window.api.arcoBoard
    const result = api ? await api.concludeFront(todoId).catch(() => null) : null
    if (result?.ok) {
      toast.success(result.message ?? t('arcoBoard.frontConcluded', 'Front concluding'))
    } else {
      toast.error(
        result?.message ?? t('arcoBoard.frontNotConcluded', 'The front was not concluded.')
      )
    }
  }
  return (
    <>
      {sessionOpen ? (
        <Button size="sm" onClick={onGoToFront}>
          <TerminalSquare className="size-3.5" />
          {t('arcoBoard.goToFront', 'Go to front')}
        </Button>
      ) : (
        <Button size="sm" onClick={onOpenFront}>
          <Play className="size-3.5" />
          {t('arcoBoard.openFront', 'Open a front')}
        </Button>
      )}
      {sessionOpen ? (
        <Button
          size="sm"
          variant="secondary"
          title={t(
            'arcoBoard.concludeFrontHint',
            'Clean and pushed: the front runs its handoff and closes'
          )}
          onClick={() => void concludeFront()}
        >
          <CircleCheckBig className="size-3.5" />
          {t('arcoBoard.concludeFront', 'Conclude front')}
        </Button>
      ) : null}
      <Button
        size="sm"
        variant="outline"
        title={t(
          'arcoBoard.contestHint',
          'Check whether this task is right, and fix it if it is not'
        )}
        onClick={onContest}
      >
        <MessageCircleQuestion className="size-3.5" />
        {t('arcoBoard.contest', 'Contest')}
      </Button>
    </>
  )
}
