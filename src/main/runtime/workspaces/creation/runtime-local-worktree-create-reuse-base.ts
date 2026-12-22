import { getLocalProjectWorktreeGitOptions } from '../../../workspaces/execution-host/project-runtime-git-options'
import { createRuntimeLocalManagedWorktree as createManagedWorktree } from './runtime-local-worktree-create'
import { resolveExplicitReuseBaseBranch } from './runtime-local-worktree-create-explicit-reuse'

/** The create with a reuse that names only its branch (CLI --reuse-branch) given that branch's own base. */
export async function createRuntimeLocalManagedWorktree<T>(
  args: Parameters<typeof createManagedWorktree<T>>[0]
) {
  const { request, repo, store } = args
  const baseBranch = await resolveExplicitReuseBaseBranch({
    request,
    repoPath: repo.path,
    gitOptions: getLocalProjectWorktreeGitOptions(store, repo)
  })
  return createManagedWorktree({ ...args, request: { ...request, baseBranch } })
}
