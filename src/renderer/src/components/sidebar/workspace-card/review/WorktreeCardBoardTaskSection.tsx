import React from 'react'
import { ListTodo } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { arcoKindLabel, arcoStageLabel } from '@/components/arco-board/arco-board-labels'
import { ArcoBoardStageDot } from '@/components/arco-board/ArcoBoardStageDot'
import {
  useFrontBoardTask,
  type BoardTaskFront
} from '@/components/arco-board/use-arco-board-snapshot'
import { normalizeTodoKind, todoStatusOf } from '../../../../../../shared/arco-board/task-kinds'
import { DetailHeader } from '../metadata/WorktreeCardMetadataControls'
import {
  WorktreeCardDetailSection,
  WorktreeCardDetailSectionContent
} from '../details/WorktreeCardDetailSection'

/**
 * The Arco board task this front (worktree) works on; its title opens it on the Tasks page. A
 * project's own folder shows none: there each terminal tab is a front of its own.
 */
export function WorktreeCardBoardTaskSection({
  front,
  closeHover
}: {
  front: BoardTaskFront
  closeHover: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const todo = useFrontBoardTask(front)
  if (!todo) {
    return null
  }
  const kind = normalizeTodoKind(todo.kind)
  const status = todoStatusOf(todo)
  return (
    <WorktreeCardDetailSection>
      <DetailHeader
        icon={<ListTodo className="size-3" />}
        label={t('arcoBoard.cardTask', 'Arco task')}
      />
      <WorktreeCardDetailSectionContent className="py-1">
        <button
          type="button"
          className="block w-full rounded-sm text-left text-xs font-medium leading-snug underline decoration-muted-foreground/50 underline-offset-2 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t('arcoBoard.cardTaskOpen', 'Open the task on the Tasks page')}
          title={t('arcoBoard.cardTaskOpen', 'Open the task on the Tasks page')}
          onClick={(event) => {
            event.stopPropagation()
            closeHover()
            useAppStore.getState().openTaskPage({ arcoBoard: true, arcoBoardTaskId: todo.id })
          }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <span className="line-clamp-2">{todo.title}</span>
        </button>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground">
          <ArcoBoardStageDot status={status} kind={kind} />
          <span className="truncate">
            {arcoKindLabel(kind)} · {arcoStageLabel(status)}
          </span>
        </div>
      </WorktreeCardDetailSectionContent>
    </WorktreeCardDetailSection>
  )
}
