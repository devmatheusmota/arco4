// A front's Azure DevOps PR, tied to its task once it exists: a PR a skill opened outside the Arco
// (the team's pr-create) gets the task's PR watch without waiting for the next sync to link it.
import { parseAdoPullRequestUrl } from '../../shared/arco-board/ado-pull-request-review'
import type { TodoItem } from '../../shared/arco-board/task-types'
import { loadSecretsFileAzureDevOpsPat } from '../azure-devops/azure-devops-secrets-file-pat'
import { getAzureDevOpsPullRequestForBranch } from '../azure-devops/client'
import type { BoardFront } from './board-fronts'
import { runBoardRoute } from './board-route-runner'
import type { OrcaRuntimeCall } from './orca-runtime-call'

/** Open tasks held by a front with a worktree of its own (a tab on the project folder has no
 *  branch of its own) and no PR yet. */
export function tasksAwaitingPullRequest(todos: readonly TodoItem[]): TodoItem[] {
  return todos.filter(
    (task) =>
      !task.completed &&
      task.status !== 'done' &&
      Boolean(task.session?.id) &&
      !task.session?.tabId &&
      (task.adoRef?.prs?.length ?? 0) === 0
  )
}

/** Links each waiting task to the active PR of its front's branch; the count it linked. */
export async function linkFrontPullRequests(
  waiting: readonly TodoItem[],
  fronts: readonly BoardFront[],
  call: OrcaRuntimeCall
): Promise<number> {
  await loadSecretsFileAzureDevOpsPat()
  let linked = 0
  for (const task of waiting) {
    const front = fronts.find(
      (entry) => entry.id === task.session?.id && !entry.isArchived && !entry.isMainWorktree
    )
    const branch = front?.branch?.replace(/^refs\/heads\//, '')
    if (!front || !branch) {
      continue
    }
    // Not an Azure DevOps repo, a remote host's path or no token: no PR, nothing to link.
    const pr = await getAzureDevOpsPullRequestForBranch(front.path, branch).catch(() => null)
    if (!pr || (pr.state !== 'open' && pr.state !== 'draft') || !parseAdoPullRequestUrl(pr.url)) {
      continue
    }
    const answer = await runBoardRoute(
      'todo/edit',
      { ref: task.id, adoRefInput: pr.url },
      {},
      { source: 'ui', call }
    )
    if (answer.ok) {
      linked += 1
      console.info(`[arco-board] PR !${pr.number} linked to task ${task.id.slice(0, 8)}`)
    }
  }
  return linked
}
