// Reuse branch refuses before any Git effect: the branch is missing, on several remotes, or checked out elsewhere.
export class WorktreeCreateReuseBranchRefusedError extends Error {}

export const WORKTREE_CREATE_REUSE_BRANCH_REFUSED_CODE = 'worktree_create_reuse_branch_refused'
