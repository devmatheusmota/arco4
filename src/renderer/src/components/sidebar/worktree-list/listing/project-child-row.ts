import { PINNED_GROUP_KEY } from '../../../../../../shared/sidebar-list/sections/group-keys'
import type { WorktreeGroupBy } from '../../../../../../shared/sidebar-list/row-types'
import {
  getProjectChildSurfaceInset,
  getWorktreeCardContentIndentDirect,
  getWorktreeCardSurfaceInsetDirect
} from '../rows/indentation'
import type { RenderRow } from './render-row'

/** A workspace listed under a project header (not Pinned): it hangs off the header's rail. */
export function isProjectChildRow(row: RenderRow, groupBy: WorktreeGroupBy): boolean {
  return groupBy === 'repo' && row.type === 'item' && row.sectionKey !== PINNED_GROUP_KEY
}

/** A root workspace row's frame: under a project it starts past the rail, its content indent unchanged. */
export function getRootWorkspaceRowGeometry(
  row: Extract<RenderRow, { type: 'item' }>,
  groupBy: WorktreeGroupBy
): { left: number; contentIndent: number } {
  const isGrouped = groupBy !== 'none'
  const surfaceInset = getWorktreeCardSurfaceInsetDirect(isGrouped, row.groupDepth)
  return {
    left: isProjectChildRow(row, groupBy)
      ? getProjectChildSurfaceInset(row.groupDepth)
      : surfaceInset,
    contentIndent: Math.max(
      0,
      getWorktreeCardContentIndentDirect(isGrouped, row.groupDepth, row.depth) - surfaceInset
    )
  }
}
