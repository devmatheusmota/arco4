import type { Worktree } from '../../../../shared/worktree/types'

// Open fronts for the fixtures whose rows have one to go to.
export const leitorFront: Worktree = {
  id: 'tab-1:6f1c2a52-7d5e-4b8a-9b1a-2c3d4e5f6a7b',
  repoId: 'soa',
  path: '/work/soa/workspaces/leitor',
  displayName: 'leitor',
  branch: 'leitor',
  head: 'abc123',
  isBare: false,
  isMainWorktree: false,
  comment: '',
  linkedIssue: null,
  linkedPR: null,
  linkedLinearIssue: null,
  isArchived: false,
  isUnread: false,
  isPinned: false,
  sortOrder: 0,
  lastActivityAt: 1
}

export const releaseFront: Worktree = {
  ...leitorFront,
  id: 'soa::/work/soa/workspaces/release',
  path: '/work/soa/workspaces/release',
  displayName: 'release',
  branch: 'release'
}
