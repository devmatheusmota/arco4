export const WORKTREE_CREATE_REUSE_BRANCH_REFUSED_CODE =
  'worktree_create_reuse_branch_refused' as const

/** Reuse branch refused before any Git effect: the branch is missing, on several remotes, or checked out elsewhere. */
export class WorktreeCreateReuseBranchRefusedError extends Error {
  readonly code = WORKTREE_CREATE_REUSE_BRANCH_REFUSED_CODE
}
