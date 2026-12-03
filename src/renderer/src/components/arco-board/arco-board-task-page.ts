import type { TaskPageData } from '@/store/slices/ui/ui-slice-contract-core'

/** The Tasks page opens on the Arco board unless a caller asks for an Orca source or item. */
export function isArcoBoardTaskPage(data: TaskPageData): boolean {
  if (data.arcoBoard !== undefined) {
    return data.arcoBoard
  }
  if (data.arcoBoardTaskId) {
    return true
  }
  return (
    !data.taskSource &&
    !data.openGitHubWorkItem &&
    !data.openGitLabWorkItem &&
    !data.openLinearIssue &&
    !data.openJiraIssue &&
    !data.preselectedRepoId &&
    !data.prefilledName
  )
}
