import { PINNED_GROUP_KEY } from '../../../../../../shared/sidebar-list/sections/group-keys'
import type { RenderRow } from '../listing/render-row'

// Project headers (h-8) carry a 20px mark; only a 2px gap separates them from their first workspace.
export const PROJECT_HEADER_ROW_HEIGHT = 32
const PROJECT_HEADER_BOTTOM_GAP = 2
// Space above a divided project header: 7px, the 1px divider, then 8px (see SectionHeader).
export const PROJECT_HEADER_DIVIDER_SPACING = 16
export const SECONDARY_GROUP_HEADER_TOP_MARGIN = 4

export function shouldUseHeaderTopSpacing(args: {
  rows: readonly RenderRow[]
  index: number
  firstHeaderIndex: number
}): boolean {
  const previousRenderRow = args.rows[args.index - 1]
  const followsCollapsedPinnedHeader =
    previousRenderRow?.type === 'header' && previousRenderRow.key === PINNED_GROUP_KEY
  return args.index !== args.firstHeaderIndex && !followsCollapsedPinnedHeader
}

export function isProjectSectionHeader(row: RenderRow | undefined): boolean {
  return row?.type === 'header' && row.icon.kind === 'project'
}

/** A project header after other content gets a divider; not the first, nor one opening its group or host. */
export function shouldDrawProjectHeaderDivider(args: {
  rows: readonly RenderRow[]
  index: number
  firstHeaderIndex: number
}): boolean {
  const row = args.rows[args.index]
  if (!isProjectSectionHeader(row) || !shouldUseHeaderTopSpacing(args)) {
    return false
  }
  const previous = args.rows[args.index - 1]
  if (previous?.type === 'host-header') {
    return false
  }
  return !(
    previous?.type === 'header' &&
    row?.type === 'header' &&
    (previous.projectGroupDepth ?? 0) < (row.projectGroupDepth ?? 0)
  )
}

export function estimateProjectHeaderRowSize(
  args: Parameters<typeof shouldUseHeaderTopSpacing>[0]
): number {
  const topSpacing = shouldDrawProjectHeaderDivider(args)
    ? PROJECT_HEADER_DIVIDER_SPACING
    : shouldUseHeaderTopSpacing(args)
      ? SECONDARY_GROUP_HEADER_TOP_MARGIN
      : 0
  return PROJECT_HEADER_ROW_HEIGHT + PROJECT_HEADER_BOTTOM_GAP + topSpacing
}
