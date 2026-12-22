import React from 'react'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { FolderWorkspacePathStatus } from '../../../../../../shared/folder-workspaces/folder-workspace-path-status'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import WorktreeContextMenu from '../../workspace-actions/context-menu/WorktreeContextMenu'
import { FolderGroupWslBridgeOfflineIndicator } from './FolderGroupWslBridgeOfflineIndicator'
import { FolderPathStatusIndicator } from './FolderPathStatusIndicator'
import { RepoHeaderMenuScope } from './repo-header-project-actions'
import { RepoScanUnavailableIndicator } from './RepoScanUnavailableIndicator'
import type { SectionHeaderRowContext } from './section-header-row-context'

/** The header's right-click menu: a main's own card menu, else the project's actions. */
export function SectionHeaderMenu({
  ctx,
  row,
  label,
  children
}: {
  ctx: SectionHeaderRowContext
  row: GroupHeaderRow
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  if (row.mainWorktree) {
    return <WorktreeContextMenu worktree={row.mainWorktree}>{children}</WorktreeContextMenu>
  }
  return (
    <RepoHeaderMenuScope
      repo={row.repo && ctx.groupBy === 'repo' ? row.repo : null}
      hostRepos={row.hostRepos}
      label={label}
      projectGroups={ctx.projectGroups}
      actions={ctx.projectActions}
    >
      {children}
    </RepoHeaderMenuScope>
  )
}

/** What is wrong with the header's folder or host, beside its title. */
export function SectionHeaderHostIndicators({
  ctx,
  row,
  label,
  projectGroupHostId,
  folderBackedProjectGroup,
  projectGroupPathStatus
}: {
  ctx: SectionHeaderRowContext
  row: GroupHeaderRow
  label: string
  projectGroupHostId: ExecutionHostId | undefined
  folderBackedProjectGroup: ProjectGroup | null
  projectGroupPathStatus: FolderWorkspacePathStatus | null
}): React.JSX.Element {
  return (
    <>
      <FolderPathStatusIndicator status={projectGroupPathStatus} />
      <FolderGroupWslBridgeOfflineIndicator
        group={folderBackedProjectGroup}
        label={label}
        hostId={projectGroupHostId}
        onDelete={ctx.onDeleteProjectGroup}
      />
      {row.repo && ctx.groupBy === 'repo' ? (
        <RepoScanUnavailableIndicator repo={row.repo} headerHostId={row.hostId} />
      ) : null}
    </>
  )
}
