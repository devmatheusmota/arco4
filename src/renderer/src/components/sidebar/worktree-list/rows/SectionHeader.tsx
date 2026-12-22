import {
  getRootProjectHeaderKey,
  getRootProjectHeaderOccurrenceKey
} from '../drag/root-project-header-drop'
import React from 'react'
import { ProjectHeaderHostLabel, ProjectHeaderHostTooltip } from './ProjectHeaderHostLabel'
import type { VirtualItem } from '@tanstack/react-virtual'
import { cn } from '@/lib/class-names'
import { RepoForkIndicator } from '@/components/repo/repo-fork-indicator'

import '@/store/project-groups/project-group-owner-routing'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import {
  getHeaderDragRepo,
  type GroupHeaderRow
} from '../../../../../../shared/sidebar-list/row-types'
import { PINNED_GROUP_KEY } from '../../../../../../shared/sidebar-list/sections/group-keys'
import '../../workspace-status/presentation/workspace-status'
import { getWorkspaceStatusFromGroupKey } from '../../../../../../shared/workspace/status/workspace-statuses'
import { translateWorkspaceStatusHeaderLabel } from '../../workspace-status/presentation/workspace-board-status-label'
import { getStickyHeaderRowProps, type StickyPushRange } from '../viewport/virtual-rows'
import { canCollapseSectionHeader, getSidebarHeaderVisual } from './header-visuals'
import { resolveProjectGroupHeaderColor } from './project-header-color'
import {
  getProjectHeaderPaddingLeft,
  PINNED_SECTION_HEADER_PADDING_LEFT,
  WORKTREE_SECTION_HEADER_PADDING_LEFT
} from './indentation'
import { ProjectHeaderMainBranch, ProjectHeaderMainSignals } from './ProjectHeaderMainSignals'
import {
  folderBackedProjectGroupOf,
  folderBackedProjectGroupPathStatus
} from './section-header-folder-group'
import { SectionHeaderHostIndicators, SectionHeaderMenu } from './section-header-scope'
import { CollapsedRepoFrontSignal } from './CollapsedRepoFrontSignal'
import {
  handleSectionHeaderKeyDown,
  isProjectHeaderMainActive,
  openProjectHeaderMain,
  ProjectHeaderDivider,
  ProjectHeaderLeadingFold,
  SectionHeaderMark,
  SectionHeaderTrailingActions
} from './section-header-parts'
import { shouldIgnoreRepoHeaderToggle, toggleSectionHeaderCollapse } from './header-event-guards'
import { SectionHeaderCollapseAffordance } from './SectionHeaderCollapseAffordance'
import { getWorktreeOptionId } from './option-dom'
import type { SectionHeaderRowContext } from './section-header-row-context'
import type { Translate } from '@/i18n/use-translate'

export function renderWorktreeSectionHeaderRow(
  args: {
    ctx: SectionHeaderRowContext
    row: GroupHeaderRow
    vItem: VirtualItem
    isActiveStickyHeader: boolean
    hasStickyHost: boolean
    stickyPush: StickyPushRange | null
    hasHeaderTopSpacing: boolean
    /** A hairline above a project header that follows another project's content. */
    hasProjectHeaderDivider?: boolean
    collapsibleHeaderKeys: ReadonlySet<string>
    measureVirtualRowElement: (element: HTMLDivElement | null) => void
  },
  t?: Translate
): React.JSX.Element {
  const { ctx, row, vItem, isActiveStickyHeader } = args
  const { headerDrag } = ctx
  const isRepoHeader = ctx.groupBy === 'repo' && row.repo !== undefined
  const isProjectGroupHeader = ctx.groupBy === 'repo' && row.projectGroup !== undefined
  const isProjectHeader = isRepoHeader || isProjectGroupHeader
  // The project's main checkout is the header itself: a click opens it, the chevron alone folds.
  const mainWorktree = isRepoHeader ? row.mainWorktree : undefined
  const isMainActive = isProjectHeaderMainActive(ctx, mainWorktree)
  const hasProjectHeaderDivider = args.hasProjectHeaderDivider === true && !isActiveStickyHeader
  const usesRootProjectDrag = Boolean(
    headerDrag.rootProjectHeaderKeys && (row.projectGroupDepth ?? 0) === 0
  )
  const headerRepo = isRepoHeader
    ? usesRootProjectDrag
      ? (row.anchorRepo ?? row.repo)
      : getHeaderDragRepo(row)
    : undefined
  const projectIdForHeader = headerRepo?.id
  const projectGroupIdForHeader =
    isProjectGroupHeader && !row.repo && typeof row.projectGroup?.id === 'string'
      ? row.projectGroup.id
      : undefined
  const projectGroupDragIdForHeader =
    row.repeated && !usesRootProjectDrag ? undefined : projectGroupIdForHeader
  // Why: rename/delete must route to the host that owns this row, not to whichever host has focus.
  const projectGroupHostIdForHeader =
    row.projectGroup && 'createdFrom' in row.projectGroup
      ? getRepoExecutionHostId(row.projectGroup)
      : undefined
  const repoHeaderIndex = headerRepo && headerDrag.repoHeaderIndexByRepoId.get(headerRepo.id)
  const repoHeaderBucketKey = headerRepo && headerDrag.repoHeaderBucketByRepoId.get(headerRepo.id)
  const projectGroupHeaderIndex =
    projectGroupDragIdForHeader !== undefined
      ? headerDrag.projectGroupHeaderIndexByGroupId.get(projectGroupDragIdForHeader)
      : undefined
  const projectGroupHeaderBucketKey =
    projectGroupDragIdForHeader !== undefined
      ? headerDrag.projectGroupHeaderBucketByGroupId.get(projectGroupDragIdForHeader)
      : undefined
  const rootProjectHeaderKey = usesRootProjectDrag ? getRootProjectHeaderKey(row) : undefined
  const rootProjectHeaderCount = rootProjectHeaderKey
    ? (headerDrag.rootProjectHeaderCountByOccurrenceKey.get(
        getRootProjectHeaderOccurrenceKey(rootProjectHeaderKey, row.hostId)
      ) ??
      headerDrag.rootProjectHeaderCountByOccurrenceKey.get(
        getRootProjectHeaderOccurrenceKey(rootProjectHeaderKey)
      ))
    : undefined
  const isDraggableRepoHeader = Boolean(
    headerDrag.canReorderRepoHeaders &&
    projectIdForHeader &&
    repoHeaderBucketKey &&
    (window.api?.ownership?.dropTarget ||
      (rootProjectHeaderCount !== undefined
        ? rootProjectHeaderCount > 1
        : (headerDrag.sidebarRepoHeaderIdsByBucket.get(repoHeaderBucketKey)?.length ?? 0) > 1))
  )
  const isDraggableProjectGroupHeader = Boolean(
    headerDrag.canReorderProjectGroupHeaders &&
    projectGroupDragIdForHeader &&
    projectGroupHeaderBucketKey &&
    (rootProjectHeaderCount !== undefined
      ? rootProjectHeaderCount > 1
      : (headerDrag.sidebarProjectGroupHeaderIdsByBucket.get(projectGroupHeaderBucketKey)?.length ??
          0) > 1)
  )
  const isDraggingThis =
    headerDrag.canReorderRepoHeaders &&
    headerDrag.repoDrag.state.draggingRepoId === projectIdForHeader
  const isDraggingThisProjectGroup =
    headerDrag.canReorderProjectGroupHeaders &&
    headerDrag.projectGroupDrag.state.draggingGroupId === projectGroupDragIdForHeader
  const headerWorkspaceStatus =
    ctx.groupBy === 'workspace-status'
      ? getWorkspaceStatusFromGroupKey(row.key, ctx.workspaceStatuses)
      : null
  const isPinnedHeader = row.key === PINNED_GROUP_KEY
  // Why: Pinned drops its glyph, so it gets its own inset and a muted, lighter title.
  const sectionPaddingLeft = isPinnedHeader
    ? PINNED_SECTION_HEADER_PADDING_LEFT
    : WORKTREE_SECTION_HEADER_PADDING_LEFT
  const headerTitleTone = isPinnedHeader
    ? 'font-medium text-muted-foreground'
    : isProjectHeader
      ? 'font-semibold text-worktree-sidebar-foreground'
      : 'font-semibold'
  const headerVisual = getSidebarHeaderVisual(row.icon, ctx.workspaceStatuses, t)
  const label = translateWorkspaceStatusHeaderLabel(
    headerWorkspaceStatus,
    row.label ?? headerVisual.label ?? ''
  )
  const hostContext =
    ctx.groupBy === 'repo' ? ctx.projectHeaderHostContexts?.get(row.key) : undefined
  const repoHeaderColor = resolveProjectGroupHeaderColor({
    groupBy: ctx.groupBy,
    headerKey: row.key,
    badgeColor: row.repo?.badgeColor
  })
  const folderBackedProjectGroup = folderBackedProjectGroupOf(row, isProjectGroupHeader)
  const projectGroupPathStatus = folderBackedProjectGroupPathStatus(ctx, folderBackedProjectGroup)
  const collapseKey = row.collapseKey ?? row.key
  const isHeaderCollapsed = ctx.collapsedGroups.has(collapseKey)
  const canToggle = args.collapsibleHeaderKeys.has(collapseKey) || isHeaderCollapsed
  const toggleHeader = (event: React.MouseEvent | React.KeyboardEvent): void =>
    toggleSectionHeaderCollapse(event, { collapseKey, canToggle }, ctx)
  // Alt still folds every project, as on any project header.
  const activateHeader = (event: React.MouseEvent | React.KeyboardEvent): void =>
    mainWorktree && !event.altKey
      ? openProjectHeaderMain(ctx, row, mainWorktree)
      : toggleHeader(event)
  // A header with nothing to toggle or open is not a button.
  const isInteractive = canToggle || mainWorktree !== undefined
  // Why: repo/project/status/pinned/other-windows share compact section chrome; flat "All" stays a simple label.
  const showHeaderCollapseAffordance = canCollapseSectionHeader(row, headerWorkspaceStatus !== null)
  const collapseAffordance =
    showHeaderCollapseAffordance && !isProjectHeader ? (
      <SectionHeaderCollapseAffordance
        collapsed={isHeaderCollapsed}
        highlightOnRowHover={isPinnedHeader}
        onToggle={toggleHeader}
      />
    ) : null
  const headerButton = (
    <ProjectHeaderHostTooltip label={label} context={hostContext}>
      <div
        id={getWorktreeOptionId(row.key)}
        // `group` keeps the host label of a header with nothing to toggle nameable.
        role={isInteractive ? 'button' : hostContext ? 'group' : undefined}
        tabIndex={isInteractive ? 0 : undefined}
        aria-label={hostContext ? `${label} — ${hostContext.label}` : undefined}
        aria-expanded={showHeaderCollapseAffordance ? !isHeaderCollapsed : undefined}
        aria-current={isMainActive ? 'page' : undefined}
        data-project-header-main={mainWorktree ? '' : undefined}
        data-project-header-main-active={isMainActive ? '' : undefined}
        data-root-project-header-key={rootProjectHeaderKey}
        data-root-project-header-host={rootProjectHeaderKey ? (row.hostId ?? '') : undefined}
        data-root-project-header-section-end={
          rootProjectHeaderKey
            ? headerDrag.rootProjectHeaderSectionEndByKey.get(
                getRootProjectHeaderOccurrenceKey(rootProjectHeaderKey, row.hostId)
              )
            : undefined
        }
        data-repo-header-id={projectIdForHeader}
        data-repo-header-index={repoHeaderIndex}
        data-repo-header-bucket={repoHeaderBucketKey}
        data-repo-header-section-end={
          projectIdForHeader
            ? headerDrag.repoHeaderSectionEndByRepoId.get(projectIdForHeader)
            : undefined
        }
        // Padding remains a drag handle; only the title shows grab so action buttons never inherit it.
        data-repo-header-drag-handle={isDraggableRepoHeader ? '' : undefined}
        data-project-group-header-id={projectGroupDragIdForHeader}
        data-project-group-header-index={projectGroupHeaderIndex}
        data-project-group-header-bucket={projectGroupHeaderBucketKey}
        data-project-group-header-section-end={
          projectGroupDragIdForHeader
            ? headerDrag.projectGroupHeaderSectionEndByGroupId.get(projectGroupDragIdForHeader)
            : undefined
        }
        data-project-group-header-drag-handle={isDraggableProjectGroupHeader ? '' : undefined}
        data-workspace-status-drop-target={headerWorkspaceStatus ? '' : undefined}
        data-workspace-status={headerWorkspaceStatus ?? undefined}
        data-workspace-pin-drop-target={isPinnedHeader ? '' : undefined}
        className={cn(
          'group relative flex w-full items-center gap-1.5 pr-2 text-left transition-all',
          isProjectHeader ? 'h-8 rounded-md' : 'h-7',
          (isDraggableRepoHeader || isDraggableProjectGroupHeader) && 'select-none',
          (mainWorktree ||
            (canToggle && !(isDraggableRepoHeader || isDraggableProjectGroupHeader))) &&
            'cursor-pointer',
          mainWorktree && !isMainActive && 'can-hover:hover:bg-worktree-sidebar-accent/50',
          isMainActive && 'bg-worktree-sidebar-accent',
          ctx.highlightedRevealRowKey === row.key &&
            'rounded-md bg-worktree-sidebar-accent ring-1 ring-worktree-sidebar-ring/50',
          (isDraggingThis || isDraggingThisProjectGroup) &&
            'bg-accent/80 ring-1 ring-ring/40 shadow-md rounded-md scale-[1.01]',
          headerWorkspaceStatus &&
            ctx.dragOverStatus === headerWorkspaceStatus &&
            'rounded-md bg-worktree-sidebar-accent ring-1 ring-worktree-sidebar-ring/40',
          isPinnedHeader &&
            ctx.pinDragOver &&
            'rounded-md bg-worktree-sidebar-accent ring-1 ring-worktree-sidebar-ring/40',
          row.repo && 'overflow-hidden'
        )}
        style={{
          // Why: non-project headers like "All" are flat-list labels; don't reserve project hierarchy indent.
          paddingLeft: isProjectHeader
            ? getProjectHeaderPaddingLeft(row.projectGroupDepth ?? 0)
            : sectionPaddingLeft
        }}
        onDragOver={
          isPinnedHeader
            ? ctx.onWorkspacePinDragOver
            : headerWorkspaceStatus
              ? (event) => ctx.onWorkspaceStatusDragOver(event, headerWorkspaceStatus)
              : undefined
        }
        onDragLeave={
          isPinnedHeader
            ? ctx.onWorkspacePinDragLeave
            : headerWorkspaceStatus
              ? ctx.onWorkspaceStatusDragLeave
              : undefined
        }
        onDrop={
          headerWorkspaceStatus
            ? (event) => ctx.onWorkspaceStatusDrop(event, headerWorkspaceStatus)
            : undefined
        }
        onPointerDown={
          isDraggableRepoHeader && headerRepo
            ? (event) => headerDrag.repoDrag.onHandlePointerDown(event, headerRepo)
            : isDraggableProjectGroupHeader && projectGroupDragIdForHeader
              ? (event) =>
                  headerDrag.projectGroupDrag.onHandlePointerDown(
                    event,
                    projectGroupDragIdForHeader
                  )
              : undefined
        }
        onClick={(event) => {
          if (!shouldIgnoreRepoHeaderToggle(event)) {
            activateHeader(event)
          }
        }}
        onKeyDown={
          isInteractive
            ? (e) =>
                handleSectionHeaderKeyDown(e, {
                  opensMain: mainWorktree !== undefined,
                  canToggle,
                  collapsed: isHeaderCollapsed,
                  activate: activateHeader,
                  toggle: toggleHeader
                })
            : undefined
        }
      >
        {/* Stretch the title’s grab area to row height; action attributes exclude buttons while padding still arms drag. */}
        <div
          data-repo-header-drag-handle={isDraggableRepoHeader ? '' : undefined}
          data-project-group-header-drag-handle={isDraggableProjectGroupHeader ? '' : undefined}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-1.5 self-stretch',
            hostContext && 'can-hover:pr-18',
            // Hover actions float without a backdrop over a header that opens its main; keep the title clear of them.
            mainWorktree && 'can-hover:group-hover:pr-12',
            (isDraggableRepoHeader || isDraggableProjectGroupHeader) &&
              (mainWorktree ? 'active:cursor-grabbing' : 'cursor-grab active:cursor-grabbing')
          )}
        >
          {isProjectHeader ? (
            <ProjectHeaderLeadingFold
              canToggle={canToggle}
              collapsed={isHeaderCollapsed}
              onToggle={toggleHeader}
            />
          ) : null}
          {isPinnedHeader ? null : (
            <SectionHeaderMark
              row={row}
              isProjectHeader={isProjectHeader}
              repoHeaderColor={repoHeaderColor}
              headerVisual={headerVisual}
            />
          )}

          {/* Beside a main's branch label the title keeps its width; the label truncates first. */}
          <div className={cn('min-w-0', mainWorktree ? 'flex-auto' : 'flex-1')}>
            <div className="flex min-w-0 items-center gap-1.5">
              <div className={cn('min-w-0 truncate text-[13px] leading-4', headerTitleTone)}>
                {label}
              </div>
              {isPinnedHeader ? collapseAffordance : null}
              {hostContext ? <ProjectHeaderHostLabel context={hostContext} /> : null}
              <RepoForkIndicator upstream={row.repo?.upstream} />
              <SectionHeaderHostIndicators
                ctx={ctx}
                row={row}
                label={label}
                projectGroupHostId={projectGroupHostIdForHeader}
                folderBackedProjectGroup={folderBackedProjectGroup}
                projectGroupPathStatus={projectGroupPathStatus}
              />
            </div>
          </div>
          {mainWorktree ? (
            // The hover actions float over this side, so it steps aside while they show.
            <div className="ml-auto flex min-w-0 shrink-[10] items-center justify-end gap-1.5 can-hover:group-hover:invisible">
              <ProjectHeaderMainBranch worktree={mainWorktree} repo={row.repo} />
              <ProjectHeaderMainSignals worktree={mainWorktree} repo={row.repo} />
              <CollapsedRepoFrontSignal row={row} shown={isHeaderCollapsed} />
            </div>
          ) : (
            <CollapsedRepoFrontSignal row={row} shown={isRepoHeader && isHeaderCollapsed} />
          )}
        </div>

        {isPinnedHeader ? null : (
          <SectionHeaderTrailingActions
            ctx={ctx}
            row={row}
            label={label}
            collapseAffordance={collapseAffordance}
            isProjectGroupHeader={isProjectGroupHeader}
            projectGroupId={projectGroupIdForHeader}
            projectGroupHostId={projectGroupHostIdForHeader}
            folderBackedProjectGroup={folderBackedProjectGroup}
            projectGroupPathStatus={projectGroupPathStatus}
            floatsOverHeader={mainWorktree !== undefined}
          />
        )}
      </div>
    </ProjectHeaderHostTooltip>
  )
  return (
    <div
      key={vItem.key}
      role="presentation"
      data-worktree-virtual-row
      data-worktree-virtual-row-key={String(vItem.key)}
      data-worktree-sticky-header=""
      data-worktree-sticky-header-active={isActiveStickyHeader ? '' : undefined}
      data-index={vItem.index}
      ref={args.measureVirtualRowElement}
      className={cn(
        'left-0 right-0',
        // Why: drop the inter-group spacer once the header pins so it sits flush at top (see getActiveStickyHeaderIndexForScroll).
        !isActiveStickyHeader &&
          (hasProjectHeaderDivider ? 'pt-[7px]' : args.hasHeaderTopSpacing && 'pt-1'),
        isActiveStickyHeader
          ? cn(
              'sticky z-20 bg-worktree-sidebar',
              // Why: when a host card is pinned, the group tier pins flush beneath it, not at the viewport top.
              args.hasStickyHost ? 'top-[35px]' : '-top-px'
            )
          : 'absolute top-0'
      )}
      {...getStickyHeaderRowProps(vItem, isActiveStickyHeader, args.stickyPush)}
    >
      {hasProjectHeaderDivider ? <ProjectHeaderDivider /> : null}
      <SectionHeaderMenu ctx={ctx} row={row} label={label}>
        {headerButton}
      </SectionHeaderMenu>
    </div>
  )
}
