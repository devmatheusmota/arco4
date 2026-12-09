import { useAppStore } from '@/store/index'
import { getResourceExecutionHostIdForWorktree } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { splitGitRemoteKey } from '../../../../../../shared/git/remotes/git-remote-identity'
import { getPublicForgeProviderForHost } from '../../../../../../shared/git/remotes/public-forge-host'
import { getRepoIdFromWorktreeId } from '../../../../../../shared/worktree/id'

/** The workspace's repo remote, as its host probed it, is on GitHub; folders and unprobed repos are not. */
export function isGitHubWorkspace(worktreeId: string): boolean {
  const state = useAppStore.getState()
  const repoId = getRepoIdFromWorktreeId(worktreeId)
  const hostId = getResourceExecutionHostIdForWorktree(state, worktreeId)
  const repo = state.repos.find(
    (candidate) => candidate.id === repoId && getRepoExecutionHostId(candidate) === hostId
  )
  const remote = splitGitRemoteKey(repo?.gitRemoteIdentity?.canonicalKey, (host) => host)
  return remote !== null && getPublicForgeProviderForHost(remote.host) === 'github'
}
