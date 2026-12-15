import { mkdir, mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const runProcess = vi.hoisted(() => vi.fn())
vi.mock('@orca/process-host', () => ({ runProcess }))

import { failedWorktreeRemovals } from './worktree-removal-table'
import { deleteFailedRemovalTrashAsAdmin } from './worktree-trash-admin-removal'

const TRASH_NAME = '.orca-trash-6dea50f9-1686-4fdd-8c3b-6ea76684e729'
const WORKTREE_ID = 'repo::/ws/MEU-PR-12696'

let root: string

function recordFailedRemoval(worktreePath: string, trashPath: string): void {
  failedWorktreeRemovals.set(WORKTREE_ID, {
    worktreeId: WORKTREE_ID,
    repoId: 'repo',
    repoPath: join(root, 'repo'),
    worktreePath,
    trashPath,
    branch: 'fix/25985',
    head: '',
    deleteBranch: false,
    force: false,
    requestedAt: 0,
    failure: { message: 'owned by another user', failedAt: 0 }
  })
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'orca-admin-trash-'))
  runProcess.mockReset()
})

afterEach(async () => {
  failedWorktreeRemovals.clear()
  await rm(root, { recursive: true, force: true })
})

// The privileged delete must only ever reach Orca's own sibling trash folder.
describe.runIf(process.platform === 'linux')('deleteFailedRemovalTrashAsAdmin', () => {
  it('never hands a path outside the sibling trash folder to the privileged delete', async () => {
    const outside = join(root, 'elsewhere', TRASH_NAME)
    await mkdir(outside, { recursive: true })
    recordFailedRemoval(join(root, 'ws', 'MEU-PR-12696'), outside)
    expect((await deleteFailedRemovalTrashAsAdmin(WORKTREE_ID)).ok).toBe(false)

    const notTrash = join(root, 'ws', 'src')
    await mkdir(notTrash, { recursive: true })
    recordFailedRemoval(join(root, 'ws', 'MEU-PR-12696'), notTrash)
    expect((await deleteFailedRemovalTrashAsAdmin(WORKTREE_ID)).ok).toBe(false)

    const target = join(root, 'precious')
    await mkdir(target, { recursive: true })
    const linked = join(root, 'ws', TRASH_NAME)
    await symlink(target, linked)
    recordFailedRemoval(join(root, 'ws', 'MEU-PR-12696'), linked)
    expect((await deleteFailedRemovalTrashAsAdmin(WORKTREE_ID)).ok).toBe(false)

    expect(runProcess).not.toHaveBeenCalled()
  })

  it('deletes only the recorded sibling trash folder', async () => {
    const trash = join(root, 'ws', TRASH_NAME)
    await mkdir(trash, { recursive: true })
    recordFailedRemoval(join(root, 'ws', 'MEU-PR-12696'), trash)
    runProcess.mockResolvedValue({ code: 0, signal: null, stdout: '', stderr: '', timedOut: false })

    expect(await deleteFailedRemovalTrashAsAdmin(WORKTREE_ID)).toEqual({ ok: true })
    expect(runProcess).toHaveBeenCalledTimes(1)
    expect(runProcess.mock.calls[0][0]).toMatchObject({
      program: 'pkexec',
      args: ['rm', '-rf', '--', trash]
    })
  })
})
