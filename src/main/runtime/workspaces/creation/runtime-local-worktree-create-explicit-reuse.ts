import { WorktreeCreateCollisionError } from '../../../../shared/new-workspace/worktree-create-collision'
import { WorktreeCreateReuseBranchRefusedError } from '../../../../shared/new-workspace/worktree-create-reuse-branch-refusal'
import { gitExecFileAsync } from '../../../git/command-runner/git-exec-file'
import { getBranchConflictKind } from '../../../git/refs/resolution/repo-branch-conflict'
import { getSelectedReviewBranch } from '../../integrations/reviews/selected-review-branch'
import type { RemoteTrackingBase } from '../../repositories/runtime-remote-fetch-controller'
import type { RuntimeManagedWorktreeCreateArgs } from './runtime-managed-worktree-create-types'
import {
  BranchCheckedOutElsewhereError,
  canCheckoutExistingLocalBranch,
  resolveCreateBranchName
} from './runtime-worktree-create-git'

/** A reuse that names only the branch (CLI --reuse-branch) starts a remote-only branch from its remote ref. */
export async function resolveExplicitReuseBaseBranch(args: {
  request: Pick<
    RuntimeManagedWorktreeCreateArgs,
    'branchIntent' | 'branchNameOverride' | 'baseBranch'
  >
  repoPath: string
  gitOptions: { wslDistro?: string }
}): Promise<string | undefined> {
  const { branchIntent, branchNameOverride: branch, baseBranch } = args.request
  if (branchIntent !== 'open-existing-v2' || baseBranch || !branch) {
    return baseBranch
  }
  const git = (argv: string[]) => gitExecFileAsync(argv, { cwd: args.repoPath, ...args.gitOptions })
  const hasCommit = (ref: string) =>
    git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).then(
      () => true,
      () => false
    )
  if (await hasCommit(`refs/heads/${branch}`)) {
    return undefined
  }
  const remotes = (await git(['remote'])).stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const holders: string[] = []
  for (const remote of remotes) {
    if (await hasCommit(`refs/remotes/${remote}/${branch}`)) {
      holders.push(remote)
    }
  }
  const remote = holders.includes('origin') ? 'origin' : holders.length === 1 ? holders[0] : null
  if (remote) {
    return `refs/remotes/${remote}/${branch}`
  }
  if (holders.length > 1) {
    throw new WorktreeCreateReuseBranchRefusedError(
      `Branch "${branch}" exists on several remotes (${holders.join(', ')}). Pass --base-branch <remote>/${branch} to pick one.`
    )
  }
  throw new WorktreeCreateReuseBranchRefusedError(
    `Branch "${branch}" was not found locally or on a remote. Fetch it first, or turn off Reuse branch to create a new one.`
  )
}

/** open-existing-v2 pins the selected branch, or refuses before any candidate is tried. */
export async function resolveExplicitReuseBranch(args: {
  request: RuntimeManagedWorktreeCreateArgs
  repo: { path: string }
  sanitizedName: string
  settings: { branchPrefix: string; branchPrefixCustom?: string }
  username: string
  baseBranch: string
  remoteTrackingBase?: RemoteTrackingBase | null
  localWorktreeGitOptions: { wslDistro?: string }
}): Promise<{ branchName: string; checkoutExistingBranch: boolean } | null> {
  if (args.request.branchIntent !== 'open-existing-v2') {
    return null
  }
  if (
    !args.request.branchNameOverride ||
    args.request.pushTarget ||
    getSelectedReviewBranch(args.request)
  ) {
    throw new Error(
      'Reuse branch requires an explicit branch selection without a review push target.'
    )
  }
  const branchName = await resolveCreateBranchName(
    args.repo.path,
    args.request.branchNameOverride,
    args.sanitizedName,
    args.settings,
    args.username,
    args.localWorktreeGitOptions
  )
  const checkoutExistingBranch = await canCheckoutExistingLocalBranch(
    args.repo.path,
    branchName,
    args.baseBranch,
    args.localWorktreeGitOptions,
    true
  ).catch((error: unknown) => {
    if (!(error instanceof BranchCheckedOutElsewhereError)) {
      throw error
    }
    // Git allows one worktree per branch; a CLI caller decides whether to join that one.
    const agent = args.request.createdWithAgent ?? '<id>'
    throw new WorktreeCreateReuseBranchRefusedError(
      args.request.cliProvenance?.kind === 'created-by-cli'
        ? `Branch "${branchName}" is already checked out at "${error.path}". To start an agent there: orca agent launch --worktree "path:${error.path}" --agent ${agent}`
        : error.message,
      { cause: error }
    )
  })
  if (!checkoutExistingBranch) {
    if (args.remoteTrackingBase?.branch !== branchName) {
      throw new Error(
        `Branch "${branchName}" was not found locally. Select its remote branch again, or turn off Reuse branch.`
      )
    }
    const conflict = await getBranchConflictKind(
      args.repo.path,
      branchName,
      args.remoteTrackingBase.ref,
      args.localWorktreeGitOptions
    )
    if (conflict) {
      throw new WorktreeCreateCollisionError(
        `Cannot reuse branch "${branchName}" because its name conflicts with an existing branch. Choose a different branch or turn off Reuse branch.`
      )
    }
  }
  return { branchName, checkoutExistingBranch }
}
