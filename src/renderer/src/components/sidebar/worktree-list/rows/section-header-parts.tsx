import React from 'react'
import { cn } from '@/lib/class-names'
import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { RepoMark } from '@/components/repo/RepoMark'
import { activateWorktreeFromSidebar } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { FolderWorkspacePathStatus } from '../../../../../../shared/folder-workspaces/folder-workspace-path-status'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import {
  isSingleHostProjectHeader,
  type GroupHeaderRow
} from '../../../../../../shared/sidebar-list/row-types'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { isActiveSidebarWorkspace } from '../../../../../../shared/sidebar-list/selection/active-workspace'
import { isFolderWorkspaceCreateDisabled } from './FolderPathStatusIndicator'
import type { getSidebarHeaderVisual } from './header-visuals'
import {
  ProjectGroupCreateWorkspaceButton,
  ProjectGroupHeaderMenu
} from './project-group-header-actions'
import { ProjectHeaderActions } from './ProjectHeaderActions'
import {
  RepoHeaderCreateWorkspaceButton,
  RepoHeaderProjectActionsMenu
} from './repo-header-project-actions'
import { SectionHeaderCollapseAffordance } from './SectionHeaderCollapseAffordance'
import { shouldIgnoreRepoHeaderToggle } from './header-event-guards'
import type { SectionHeaderRowContext } from './section-header-row-context'

/** Enter and Space activate a header; on one that opens its main, the arrows fold and unfold it, as in a tree. */
export function handleSectionHeaderKeyDown(
  event: React.KeyboardEvent<HTMLElement>,
  header: {
    opensMain: boolean
    canToggle: boolean
    collapsed: boolean
    activate: (event: React.KeyboardEvent) => void
    toggle: (event: React.KeyboardEvent) => void
  }
): void {
  if (shouldIgnoreRepoHeaderToggle(event)) {
    return
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    header.activate(event)
    return
  }
  const folds =
    header.opensMain &&
    header.canToggle &&
    (event.key === 'ArrowLeft' ? !header.collapsed : event.key === 'ArrowRight' && header.collapsed)
  if (folds) {
    event.preventDefault()
    header.toggle(event)
  }
}

/** Opens a project's main checkout from the header that stands for it, as its card click did. */
export function openProjectHeaderMain(
  ctx: SectionHeaderRowContext,
  row: GroupHeaderRow,
  main: NonNullable<GroupHeaderRow['mainWorktree']>
): void {
  ctx.onWorktreeCardClick?.()
  void activateWorktreeFromSidebar(
    main.id,
    main.hostId ?? (row.repo ? getRepoExecutionHostId(row.repo) : undefined)
  )
}

export function isProjectHeaderMainActive(
  ctx: SectionHeaderRowContext,
  main: GroupHeaderRow['mainWorktree']
): boolean {
  return (
    main !== undefined &&
    isActiveSidebarWorkspace(main, {
      worktreeId: ctx.activeWorktreeId ?? null,
      hostId: ctx.activeWorkspaceExecutionHostId ?? null
    })
  )
}

/** Keep in step with PROJECT_HEADER_DIVIDER_SPACING: 7px above (the row's pt), this 1px rule, 8px below. */
export function ProjectHeaderDivider(): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="mx-1 mb-2 border-t border-worktree-sidebar-section-divider"
    />
  )
}

/** Fold arrows lead project headers; one that cannot fold keeps the column so titles line up. */
export function ProjectHeaderLeadingFold({
  canToggle,
  collapsed,
  onToggle
}: {
  canToggle: boolean
  collapsed: boolean
  onToggle: (event: React.MouseEvent<HTMLDivElement>) => void
}): React.JSX.Element {
  return canToggle ? (
    <SectionHeaderCollapseAffordance
      collapsed={collapsed}
      onToggle={onToggle}
      className="size-4 rounded-sm"
    />
  ) : (
    <span aria-hidden="true" className="size-4 shrink-0" />
  )
}

/** The header's leading mark: the project's 20px mark, a group's glyph, or a lane's icon. */
export function SectionHeaderMark({
  row,
  isProjectHeader,
  repoHeaderColor,
  headerVisual
}: {
  row: GroupHeaderRow
  isProjectHeader: boolean
  repoHeaderColor: string | null | undefined
  headerVisual: ReturnType<typeof getSidebarHeaderVisual>
}): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center',
        isProjectHeader ? 'size-5 rounded-[5px]' : 'size-4 rounded-[4px]',
        repoHeaderColor ? 'text-muted-foreground' : headerVisual.tone
      )}
    >
      {row.repo && repoHeaderColor ? (
        // Same resolved mark as the workspace cards, so auto colors and clash boxes match.
        <RepoMark repo={row.repo} size={isProjectHeader ? 'lg' : 'md'} />
      ) : row.repo ? (
        <RepoIconGlyph
          repoIcon={row.repo.repoIcon}
          className={isProjectHeader ? 'size-5' : 'size-4'}
          iconClassName={isProjectHeader ? 'size-4' : 'size-3.5'}
        />
      ) : (
        <headerVisual.icon className={isProjectHeader ? 'size-3.5' : 'size-3'} />
      )}
    </div>
  )
}

/** The hover actions at a header's right edge: fold (non-project headers), group menu, create, project menu. */
export function SectionHeaderTrailingActions({
  ctx,
  row,
  label,
  collapseAffordance,
  isProjectGroupHeader,
  projectGroupId,
  projectGroupHostId,
  folderBackedProjectGroup,
  projectGroupPathStatus,
  floatsOverHeader
}: {
  ctx: SectionHeaderRowContext
  row: GroupHeaderRow
  label: string
  collapseAffordance: React.ReactNode
  isProjectGroupHeader: boolean
  projectGroupId: string | undefined
  projectGroupHostId: ExecutionHostId | undefined
  folderBackedProjectGroup: ProjectGroup | null
  projectGroupPathStatus: FolderWorkspacePathStatus | null
  /** A header that opens its main paints its own hover; the actions float over it without a backdrop. */
  floatsOverHeader: boolean
}): React.JSX.Element {
  return (
    <ProjectHeaderActions className={floatsOverHeader ? 'can-hover:bg-transparent' : undefined}>
      {collapseAffordance}

      {isProjectGroupHeader && !row.repo && projectGroupId ? (
        <ProjectGroupHeaderMenu
          groupId={projectGroupId}
          hostId={projectGroupHostId}
          label={label}
          projectGroup={folderBackedProjectGroup}
          onRefreshProjectGroup={ctx.onRefreshProjectGroup}
          onRename={ctx.onRenameProjectGroup}
          onDelete={ctx.onDeleteProjectGroup}
        />
      ) : null}

      {folderBackedProjectGroup ? (
        <ProjectGroupCreateWorkspaceButton
          projectGroup={folderBackedProjectGroup}
          label={label}
          pathStatus={projectGroupPathStatus}
          disabled={isFolderWorkspaceCreateDisabled(projectGroupPathStatus)}
          onCreate={ctx.onCreateFolderWorkspace}
        />
      ) : null}

      {row.repo && ctx.groupBy === 'repo' ? (
        <RepoHeaderProjectActionsMenu
          repo={row.repo}
          hostRepos={row.hostRepos}
          label={label}
          projectGroups={ctx.projectGroups}
          actions={ctx.projectActions}
        />
      ) : null}

      {row.repo && ctx.groupBy === 'repo' ? (
        <RepoHeaderCreateWorkspaceButton
          key={`${row.repo.executionHostId ?? 'local'}:${row.repo.connectionId ?? ''}`}
          repo={row.repo}
          label={label}
          pinHost={isSingleHostProjectHeader(row)}
          onCreateForRepo={ctx.projectActions.onCreateForRepo}
        />
      ) : null}
    </ProjectHeaderActions>
  )
}
