// The Projects list as the sidebar lays it out: each project's main checkout drawn as its header
// (open and with agents, on a feature branch, parked), a folded project, a header-only project and
// a nested family hanging off the project's rail.
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { VirtualItem } from '@tanstack/react-virtual'
import { useAppStore } from '@/store'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { selectDrawsWorktreeCardV2 } from '@/store/appearance/worktree-card-style'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { getDefaultSettings } from '../../../../../../shared/orca-profiles/constants'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { WorkspacePort } from '../../../../../../shared/workspace/ports/workspace-ports'
import { getWorktreeHostIdentity } from '../../../../../../shared/worktree/host-qualified-identity'
import { keepsMainWithSessionListed } from '../listing/main-worktree-sessions'
import { planSidebarRows } from '../../../../../../shared/sidebar-list/sidebar-row-plan'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { MINUTE, seedWorkspaces, type WorkspaceSeed } from '../../worktree-card-slot-fixture-seeds'
import type { WorktreeSidebarHeaderDrag } from '../drag/use-header-drag'
import { buildLineageRowProjection } from '../listing/lineage-row-projection'
import { getRenderRowKey, type RenderRow } from '../listing/render-row'
import { estimateRenderRowSize } from '../viewport/virtual-rows'
import { renderWorktreeVirtualRow, type WorktreeVirtualRowContext } from './virtual-row-dispatch'

const NOW = Date.now()
const noop = (): void => undefined
const EMPTY_MAP = new Map()

function repo(id: string, displayName: string, badgeColor: string, extra?: Partial<Repo>): Repo {
  return { id, path: `/fixture/${id}`, displayName, badgeColor, addedAt: 0, ...extra }
}

const REPOS: Repo[] = [
  repo('home', '~', '#ef4444', { kind: 'folder' }),
  repo('api', 'api', '#f97316'),
  repo('web', 'web', '#eab308'),
  repo('mobile', 'mobile', '#22c55e'),
  repo('orca', 'orca', '#737373'),
  repo('catalog', 'catalog', '#d97706'),
  repo('skills', 'skills', '#14b8a6'),
  repo('web-next', 'web-next', '#8b5cf6')
]

function mainCheckout(repoId: string, branch: string, idleMinutes: number): Worktree {
  return makeWorktree({
    id: `${repoId}-main`,
    repoId,
    path: `/fixture/${repoId}`,
    branch: `refs/heads/${branch}`,
    displayName: branch,
    isMainWorktree: true,
    lastActivityAt: NOW - idleMinutes * MINUTE
  })
}

function front(repoId: string, id: string, name: string, minutesAgo: number): Worktree {
  return makeWorktree({
    id,
    repoId,
    path: `/fixture/${repoId}/${id}`,
    branch: `refs/heads/${id}`,
    displayName: name,
    lastActivityAt: NOW - minutesAgo * MINUTE
  })
}

const API_MAIN = mainCheckout('api', 'main', 13)
const WORKTREES: Worktree[] = [
  API_MAIN,
  mainCheckout('web', 'main', 60),
  front('web', 'web-fix', 'fix-request-timeout', 3),
  front('web', 'web-review', 'review-adjustments', 40),
  mainCheckout('mobile', 'feat/native-shell', 7 * 24 * 60),
  mainCheckout('orca', 'main', 7 * 24 * 60),
  mainCheckout('catalog', 'main', 60),
  mainCheckout('skills', 'main', 5 * 24 * 60),
  mainCheckout('web-next', 'main', 18 * 60),
  front('web-next', 'research', '[RESEARCH] Checkout redesign | step 2 - flow', 0),
  front('web-next', 'spec', '[SPEC] Checkout redesign | step 2 - flow', 0),
  front('web-next', 'tasks', '[TASKS] Checkout redesign | step 2 - flow', 1),
  front('web-next', 'breadcrumb', '[TASK] Breadcrumbs in the settings editor', 18)
]

// RESEARCH was opened from web-next's main: with the main drawn as the header, it lists at the top.
const LINEAGE: [child: string, parent: string][] = [
  ['research', 'web-next-main'],
  ['spec', 'research'],
  ['tasks', 'spec']
]

const SEEDS: WorkspaceSeed[] = [
  {
    id: API_MAIN.id,
    name: 'main',
    agents: [
      { agentType: 'claude', state: 'done', minutesAgo: 13 },
      { agentType: 'claude', state: 'done', minutesAgo: 13 }
    ]
  },
  {
    id: 'web-fix',
    name: 'fix',
    agents: [{ agentType: 'claude', state: 'working', minutesAgo: 0 }]
  },
  {
    id: 'research',
    name: 'research',
    agents: [{ agentType: 'claude', state: 'done', minutesAgo: 0, unread: true }]
  },
  {
    id: 'spec',
    name: 'spec',
    agents: [{ agentType: 'claude', state: 'done', minutesAgo: 0, unread: true }]
  },
  {
    id: 'tasks',
    name: 'tasks',
    agents: [{ agentType: 'claude', state: 'working', minutesAgo: 1 }]
  },
  {
    id: 'breadcrumb',
    name: 'breadcrumb',
    agents: [{ agentType: 'claude', state: 'done', minutesAgo: 18 }]
  }
]

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a workspace port row reads only these fields.
const API_PORT = {
  id: 'api-port',
  kind: 'workspace',
  bindHost: '127.0.0.1',
  connectHost: 'localhost',
  port: 3000,
  protocol: 'http',
  owner: {
    worktreeId: API_MAIN.id,
    repoId: 'api',
    displayName: 'main',
    path: API_MAIN.path,
    confidence: 'cwd'
  }
} as WorkspacePort

function setup(): void {
  seedWorkspaces(SEEDS, NOW)
  // The repo's default branch, so mobile's main on a feature branch shows it.
  Reflect.set(window.api.repos, 'getBaseRefDefault', async () => ({
    defaultBaseRef: 'origin/main',
    remoteCount: 1
  }))
  useAppStore.setState({
    settings: {
      ...getDefaultSettings('/home/fixture'),
      experimentalNewWorktreeCardStyle: true,
      experimentalWorktreeCardV2: true
    },
    worktreeCardProperties: ['status', 'inline-agents'],
    repos: REPOS,
    worktreesByRepo: Object.fromEntries(
      REPOS.map((entry) => [entry.id, WORKTREES.filter((row) => row.repoId === entry.id)])
    ),
    workspacePortScan: {
      key: 'fixture',
      result: { platform: 'linux', scannedAt: NOW, ports: [API_PORT] }
    }
  })
}

function planRows(collapsedKeys: readonly string[]): RenderRow[] {
  const repoMap = new Map(REPOS.map((entry) => [entry.id, entry]))
  const identityById = new Map(WORKTREES.map((row) => [row.id, getWorktreeHostIdentity(row)]))
  return planSidebarRows({
    groupBy: 'repo',
    sortBy: 'manual',
    worktrees: WORKTREES,
    repoMap,
    repos: REPOS,
    prGroupOf: () => 'in-progress',
    workspaceStatuses: [],
    projectOrderBy: 'manual',
    repoOrder: new Map(REPOS.map((entry, index) => [entry.id, index])),
    lineageById: {},
    lineageParentIdentities: new Map(
      LINEAGE.map(([child, parent]) => [identityById.get(child)!, identityById.get(parent)!])
    ),
    worktreeMap: new Map(WORKTREES.map((row) => [row.id, row])),
    nestLineage: true,
    projectGroups: [],
    placeholderRepoIds: new Set(['home']),
    importedWorktreesByRepo: new Map(),
    newExternalWorktreesInboxByRepo: new Map(),
    pendingCreations: [],
    folderWorkspaces: [],
    defaultHostId: 'local',
    pinnedDisplayPolicy: 'single-location',
    filterRepoIds: [],
    keepMain: keepsMainWithSessionListed(useAppStore.getState().agentStatusByPaneKey.projection)
  }).render(new Set(collapsedKeys))
}

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: non-draggable project headers read only these fields.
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

const worktreeDragState = {
  draggingWorktreeId: null,
  sourceGroupKey: null,
  dropIndex: null,
  dropIndicatorY: null,
  previewOffsetsByWorktreeId: new Map(),
  pointerY: null,
  lineageDropTargetIdentity: null
}

/** A workspace row in normal flow; its tree guides need the row's height, which the list measures. */
function MeasuredWorkspaceRow({
  render
}: {
  render: (size: number) => React.ReactNode
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(() => setSize(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="relative [&>[data-worktree-virtual-row]]:static">
      {render(size)}
    </div>
  )
}

function ProjectSectionsPreview({
  collapsedKeys,
  activeWorktreeId
}: {
  collapsedKeys: readonly string[]
  activeWorktreeId: string
}): React.JSX.Element {
  const settings = useAppStoreKey('settings')
  const v2 = useAppStoreFields(['settings', 'worktreeCardsIntroChoice'], selectDrawsWorktreeCardV2)
  const rows = useMemo(() => planRows(collapsedKeys), [collapsedKeys])
  const projection = buildLineageRowProjection(rows, 'repo', true, false, { v2 })
  const firstHeaderIndex = rows.findIndex((row) => row.type === 'header')
  const collapsedGroups = new Set(collapsedKeys)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a still list with no drag, host or folder rows reads only these fields.
  const ctx = {
    dragUnitsByRow: new Map(),
    hiddenDragRanges: [],
    projection,
    newCardStyleV2: v2,
    activeFamilyRoots: new Set(),
    renderRows: rows,
    firstHeaderIndex,
    activeStickyHeaderIndexRef: { current: null },
    activeStickyHostIndexRef: { current: null },
    measureVirtualRowElement: noop,
    groupBy: 'repo',
    workspaceStatuses: [],
    activeWorktreeId,
    worktreeDragState,
    orderedHostIds: [],
    toggleGroupWithScrollAnchor: noop,
    importedWorktreeCardActionState: new Map(),
    newExternalWorktreeInboxActionState: new Map(),
    header: {
      groupBy: 'repo',
      collapsedGroups,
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
      onWorkspaceStatusDrop: noop,
      activeWorktreeId,
      activeWorkspaceExecutionHostId: null
    },
    item: {
      settings,
      groupBy: 'repo',
      groupKeyByRowKey: new Map(),
      groupIndexByRowKey: new Map(),
      agentSendTargetWorktreeId: null,
      worktreeDragState,
      nativeLineageDropTargetIdentity: null,
      activeWorktreeId,
      activeWorkspaceExecutionHostId: null,
      currentWorktreeId: null,
      highlightedRevealRowKey: null,
      selectedWorktreeIds: new Set(),
      selectedWorktrees: [],
      getActiveSurfaceVariant: () => 'primary',
      getLineageToggleHandler: () => noop,
      onSelectionGesture: () => false,
      onContextMenuSelect: () => [],
      onImmediateActivate: noop,
      onRowClickCapture: noop,
      onRowPointerDown: noop,
      onCardDragStart: noop,
      onCardDragEnd: noop
    }
  } as unknown as WorktreeVirtualRowContext
  return (
    <div className="bg-worktree-sidebar py-1.5 pl-1 text-worktree-sidebar-foreground">
      {rows.map((row, index) => {
        const key = getRenderRowKey(row)
        const vItem = (size: number): VirtualItem => ({
          key,
          index,
          start: 0,
          end: size,
          size,
          lane: 0
        })
        // Headers keep the virtualizer's slot height; workspace rows size to their cards.
        if (row.type === 'header') {
          const size = estimateRenderRowSize(rows, index, firstHeaderIndex, null)
          return (
            <div key={key} className="relative" style={{ height: size }}>
              {renderWorktreeVirtualRow(ctx, row, vItem(size))}
            </div>
          )
        }
        return (
          <MeasuredWorkspaceRow
            key={key}
            render={(size) => renderWorktreeVirtualRow(ctx, row, vItem(size))}
          />
        )
      })}
    </div>
  )
}

const FOLDED = ['repo:web']

/** api's main is open and has agent sessions, so it keeps its own row under the header. */
export const mainOpen = defineFixture({
  width: 453,
  setup,
  render: () => <ProjectSectionsPreview collapsedKeys={FOLDED} activeWorktreeId={API_MAIN.id} />
})

/** A front is open; every header is quiet except the ones whose main has work. */
export const frontOpen = defineFixture({
  width: 300,
  setup,
  render: () => <ProjectSectionsPreview collapsedKeys={FOLDED} activeWorktreeId="spec" />
})
