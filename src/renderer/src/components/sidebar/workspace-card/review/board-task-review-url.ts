import { arcoAdoLinks } from '@/components/arco-board/arco-board-ado-links'
import type { TodoItem } from '../../../../../../shared/arco-board/task-types'
import type { WorktreeCardPrDisplay } from './worktree-card-pr-display'

/**
 * An Azure DevOps PR the front links has no URL until Orca reads it with a token; the front's
 * board task already names its organization, project and repository, which is enough for one.
 */
export function withBoardTaskReviewUrl(
  display: WorktreeCardPrDisplay | null,
  task: TodoItem | null
): WorktreeCardPrDisplay | null {
  if (!display || display.provider !== 'azure-devops' || display.url || !task) {
    return display
  }
  const link = arcoAdoLinks(task.adoRef).find((entry) => entry.key === `pr:${display.number}`)
  if (!link) {
    return display
  }
  // A placeholder ("PR details unavailable") has no state; the repository says more.
  return { ...display, url: link.url, title: display.state ? display.title : link.label }
}
