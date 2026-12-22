import React, { useMemo } from 'react'
import { GitBranch, GitCommitHorizontal } from 'lucide-react'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { selectDrawsWorktreeCardV2 } from '@/store/appearance/worktree-card-style'
import { getWorkspacePortsByWorktreeId } from '@/lib/workspace-ports/workspace-port-groups'
import { DEFAULT_AGENT_ACTIVITY_DISPLAY_MODE } from '../../../../../../shared/agent-status/presentation/agent-activity-display-mode'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { getWorktreeGitIdentityDisplay } from '../../../../../../shared/worktree/row-display/git-identity-display'
import { useIsSleepingWorktree } from '../../workspace-actions/sleep/use-worktree-sleep-state'
import { useWorktreeAgentRows } from '../../workspace-card/activity/useWorktreeAgentRows'
import { WorktreeCardAgentMarkStack } from '../../workspace-card/activity/WorktreeCardAgentMarkStack'
import { EMPTY_WORKSPACE_PORTS } from '../../workspace-card/controller/worktree-card-model'
import { WorktreeCardPortsTrigger } from '../../workspace-card/details/WorktreeCardPorts'
import {
  useWorktreeCardTitleStatus,
  WorktreeCardTitleStatusProvider,
  type TitleStatusCard
} from '../../workspace-card/surface/worktree-card-title-status'
import { WorktreeCardTitleStatus } from '../../workspace-card/surface/worktree-card-title-status-row'
import type { DashboardAgentRow } from '@/components/dashboard/rows/dashboard-agent-row'
import { useRepoDefaultBranch } from './use-repo-default-branch'

/** The main checkout's branch, shown only when it is not the repo's default (or HEAD is detached). */
export function ProjectHeaderMainBranch({
  worktree,
  repo
}: {
  worktree: Worktree
  repo: Repo | undefined
}): React.JSX.Element | null {
  const identity = getWorktreeGitIdentityDisplay(worktree)
  const defaultBranch = useRepoDefaultBranch(identity?.kind === 'branch' ? repo : undefined)
  if (!identity) {
    return null
  }
  if (identity.kind === 'branch' && (!defaultBranch || defaultBranch === identity.branchName)) {
    return null
  }
  const Icon = identity.kind === 'branch' ? GitBranch : GitCommitHorizontal
  const label = identity.kind === 'branch' ? identity.branchName : identity.shortHead
  return (
    <span
      data-project-header-main-branch=""
      title={identity.kind === 'branch' ? identity.branchName : identity.tooltip}
      className="inline-flex min-w-0 shrink items-center gap-1 rounded bg-worktree-sidebar-accent/70 px-1.5 py-0.5 font-mono text-2xs leading-none text-muted-foreground"
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  )
}

function MainSignals({
  worktree,
  agents
}: {
  worktree: Worktree
  agents: readonly DashboardAgentRow[]
}): React.JSX.Element | null {
  const status = useWorktreeCardTitleStatus()
  const ports = useAppStoreKey('workspacePortScan', (scan) => {
    const scanResult = scan?.result
    return scanResult
      ? (getWorkspacePortsByWorktreeId(scanResult).get(worktree.id) ?? EMPTY_WORKSPACE_PORTS)
      : EMPTY_WORKSPACE_PORTS
  })
  // A parked main says nothing: no open agent, nothing unread, no live or pending work.
  const live =
    status !== null &&
    (agents.length > 0 ||
      status.unread ||
      status.liveWork !== null ||
      status.ownAttention !== null ||
      status.exceptions.length > 0)
  if (!live && ports.length === 0) {
    return null
  }
  return (
    <span data-project-header-main-signals="" className="flex shrink-0 items-center gap-1.5">
      {live && agents.length > 0 ? (
        // The stack's own click unfolds a card's agent list; on the header it reads as the main's agents.
        <span inert className="flex">
          <WorktreeCardAgentMarkStack
            worktreeId={worktree.id}
            executionHostId={worktree.hostId}
            agents={agents}
          />
        </span>
      ) : null}
      {live ? <WorktreeCardTitleStatus /> : null}
      <WorktreeCardPortsTrigger ports={ports} />
    </span>
  )
}

/** What the project's main checkout is doing, drawn on the header that stands for it. */
export function ProjectHeaderMainSignals({
  worktree,
  repo
}: {
  worktree: Worktree
  repo: Repo | undefined
}): React.JSX.Element {
  const newCardStyleV2 = useAppStoreFields(
    ['settings', 'worktreeCardsIntroChoice'],
    selectDrawsWorktreeCardV2
  )
  const agentActivityDisplayMode =
    useAppStoreKey('agentActivityDisplayMode') ?? DEFAULT_AGENT_ACTIVITY_DISPLAY_MODE
  const agents = useWorktreeAgentRows(worktree.id, true, worktree.hostId)
  const sleeping = useIsSleepingWorktree(worktree.id)
  const card = useMemo<TitleStatusCard>(
    () => ({
      worktree,
      repo,
      showStatus: true,
      // No agent lines under a header: every agent's state rolls up into its pills.
      showInlineAgentList: false,
      lineageCollapsed: false,
      lineageDescendantIdentities: undefined,
      lineageChildRefs: undefined,
      showLineageChildChip: false,
      newCardStyleV2,
      inlineAgentRows: agents,
      isRuntimeDisconnected: false,
      isSshDisconnected: false,
      agentActivityDisplayMode
    }),
    [agentActivityDisplayMode, agents, newCardStyleV2, repo, worktree]
  )
  return (
    <WorktreeCardTitleStatusProvider card={card} sleeping={sleeping}>
      <MainSignals worktree={worktree} agents={agents} />
    </WorktreeCardTitleStatusProvider>
  )
}
