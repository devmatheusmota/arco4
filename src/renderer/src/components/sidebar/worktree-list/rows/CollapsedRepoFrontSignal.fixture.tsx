import React from 'react'
import type { VirtualItem } from '@tanstack/react-virtual'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import { seedWorkspaces, type WorkspaceSeed } from '../../worktree-card-slot-fixture-seeds'
import type { WorktreeSidebarHeaderDrag } from '../drag/use-header-drag'
import type { SectionHeaderRowContext } from './section-header-row-context'
import { renderWorktreeSectionHeaderRow } from './SectionHeader'

// Folded repo rows as the sidebar shows them: nothing open, one finished front not yet read,
// three fronts where one needs permission, one working front, a failed one.
const SEEDS: WorkspaceSeed[] = [
  { id: 'idle-main', name: 'main', agents: [] },
  {
    id: 'dotfiles-answer',
    name: 'teams-resposta-nativa',
    agents: [{ agentType: 'claude', state: 'done', minutesAgo: 4 }],
    manualUnread: true
  },
  {
    id: 'web-permission',
    name: 'pr-adjust-12602',
    agents: [{ agentType: 'claude', state: 'waiting', minutesAgo: 1, toolName: 'Bash' }]
  },
  {
    id: 'web-working',
    name: 'investigate-26068',
    agents: [{ agentType: 'claude', state: 'working', minutesAgo: 0 }]
  },
  {
    id: 'web-done',
    name: 'refinamento-25458',
    agents: [{ agentType: 'claude', state: 'done', minutesAgo: 30 }]
  },
  {
    id: 'api-working',
    name: 'estimativa-bot',
    agents: [{ agentType: 'claude', state: 'working', minutesAgo: 0 }]
  },
  {
    id: 'skills-failed',
    name: 'b2b-conhecimento',
    agents: [{ agentType: 'claude', state: 'done', minutesAgo: 12, failed: true }]
  }
]

function repo(id: string, displayName: string, badgeColor: string): Repo {
  return { id, path: `/repo/${id}`, displayName, badgeColor, addedAt: 0 }
}

const HEADERS: { repo: Repo; worktreeIds: string[] }[] = [
  { repo: repo('canais-dark', 'Canais Dark', '#a855f7'), worktreeIds: ['idle-main'] },
  { repo: repo('dotfiles', 'dotfiles', '#0ea5e9'), worktreeIds: ['dotfiles-answer'] },
  {
    repo: repo('web', 'WEB 2.0', '#f97316'),
    worktreeIds: ['web-permission', 'web-working', 'web-done']
  },
  { repo: repo('api', 'API', '#22c55e'), worktreeIds: ['api-working'] },
  { repo: repo('acme-skills', 'ACME Skills', '#ef4444'), worktreeIds: ['skills-failed'] },
  { repo: repo('jogos', 'Jogos Android', '#eab308'), worktreeIds: [] }
]

const EMPTY_MAP = new Map()
const noop = (): void => undefined

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a folded, non-draggable repo header reads only these fields.
const headerDrag = {
  rootProjectHeaderKeys: null,
  canReorderRepoHeaders: false,
  canReorderProjectGroupHeaders: false,
  rootProjectHeaderCountByOccurrenceKey: EMPTY_MAP,
  rootProjectHeaderSectionEndByKey: EMPTY_MAP,
  sidebarRepoHeaderIdsByBucket: EMPTY_MAP,
  sidebarProjectGroupHeaderIdsByBucket: EMPTY_MAP,
  repoHeaderIndexByRepoId: EMPTY_MAP,
  repoHeaderBucketByRepoId: EMPTY_MAP,
  projectGroupHeaderIndexByGroupId: EMPTY_MAP,
  projectGroupHeaderBucketByGroupId: EMPTY_MAP,
  repoHeaderSectionEndByRepoId: EMPTY_MAP,
  projectGroupHeaderSectionEndByGroupId: EMPTY_MAP,
  repoDrag: { state: { draggingRepoId: null }, onHandlePointerDown: noop },
  projectGroupDrag: { state: { draggingGroupId: null }, onHandlePointerDown: noop }
} as unknown as WorktreeSidebarHeaderDrag

function makeContext(collapsedKeys: string[]): SectionHeaderRowContext {
  return {
    groupBy: 'repo',
    collapsedGroups: new Set(collapsedKeys),
    workspaceStatuses: [],
    projectGroups: [],
    highlightedRevealRowKey: null,
    dragOverStatus: null,
    pinDragOver: false,
    headerDrag,
    getCachedFolderWorkspacePathStatus: () => null,
    toggleGroupWithScrollAnchor: noop,
    projectActions: {
      getWorktreeVisibilityDefaults: () => undefined,
      onOpenRepoSettings: noop,
      onOpenWorktreeVisibility: noop,
      onCreateGroupFromRepo: noop,
      onMoveProjectToGroup: noop,
      onRemoveProjectFromGroup: noop,
      onRemoveProject: noop,
      onCreateForRepo: noop
    },
    onRenameProjectGroup: noop,
    onDeleteProjectGroup: noop,
    onCreateFolderWorkspace: noop,
    onWorkspaceStatusDragOver: noop,
    onWorkspaceStatusDragLeave: noop,
    onWorkspacePinDragOver: noop,
    onWorkspacePinDragLeave: noop,
    onWorkspaceStatusDrop: noop
  }
}

function headerRow(header: (typeof HEADERS)[number]): GroupHeaderRow {
  return {
    type: 'header',
    key: `repo:${header.repo.id}`,
    label: header.repo.displayName,
    count: Math.max(header.worktreeIds.length, 1),
    icon: { kind: 'project' },
    repo: header.repo,
    projectGroupDepth: 0,
    worktreeIds: header.worktreeIds
  }
}

function FoldedRepoRows({ collapsed }: { collapsed: boolean }): React.JSX.Element {
  const rows = HEADERS.map(headerRow)
  const ctx = makeContext(collapsed ? rows.map((row) => row.key) : [])
  return (
    <div className="bg-worktree-sidebar py-2">
      {rows.map((row, index) => {
        const vItem: VirtualItem = { key: row.key, index, start: 0, end: 32, size: 32, lane: 0 }
        return (
          <div key={row.key} className="relative h-8">
            {renderWorktreeSectionHeaderRow({
              ctx,
              row,
              vItem,
              isActiveStickyHeader: false,
              hasStickyHost: false,
              stickyPush: null,
              hasHeaderTopSpacing: false,
              collapsibleHeaderKeys: new Set(rows.map((headerRowItem) => headerRowItem.key)),
              measureVirtualRowElement: noop
            })}
          </div>
        )
      })}
    </div>
  )
}

const setup = (): void => seedWorkspaces(SEEDS, Date.now())

export const folded = defineFixture({
  width: 300,
  setup,
  render: () => <FoldedRepoRows collapsed />
})

// Open headers stay quiet: their fronts are on screen below them.
export const open = defineFixture({
  width: 300,
  setup,
  render: () => <FoldedRepoRows collapsed={false} />
})
