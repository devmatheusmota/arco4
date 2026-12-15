import { lstat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { runProcess } from '@orca/process-host'
import { runMacPrivilegedCommand } from '../../cli/installation/cli-privileged-processes'
import { getErrorCode } from '../../git/worktrees/worktree-operation-options'
import { isWorktreeTrashPath } from './worktree-trash-rename'
import { failedWorktreeRemovals } from './worktree-removal-table'

export type AdminTrashRemovalResult = { ok: true } | { ok: false; error: string }

// pkexec: 126 when the authorization dialog is dismissed, 127 when authorization fails.
const PKEXEC_NOT_AUTHORIZED = new Set([126, 127])

function quotePosix(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`
}

/** The trash this failed removal recorded, only when it is Orca's own sibling `.orca-trash-*` folder. */
async function recordedTrashPath(worktreeId: string): Promise<string | null> {
  const record = failedWorktreeRemovals.get(worktreeId)
  if (!record?.trashPath || !isWorktreeTrashPath(record.trashPath)) {
    throw new Error('This workspace has no failed cleanup left in an Orca trash folder.')
  }
  const trashPath = resolve(record.trashPath)
  if (dirname(trashPath) !== dirname(resolve(record.worktreePath))) {
    throw new Error(`Refusing to delete ${trashPath}: it is not beside the workspace folder.`)
  }
  try {
    const stats = await lstat(trashPath)
    if (stats.isSymbolicLink() || !stats.isDirectory()) {
      throw new Error(`Refusing to delete ${trashPath}: it is not a folder.`)
    }
  } catch (error) {
    if (getErrorCode(error) === 'ENOENT') {
      return null
    }
    throw error
  }
  return trashPath
}

async function removeAsAdministrator(trashPath: string): Promise<void> {
  if (process.platform === 'darwin') {
    await runMacPrivilegedCommand(`/bin/rm -rf -- ${quotePosix(trashPath)}`)
    return
  }
  if (process.platform !== 'linux') {
    throw new Error('Deleting as administrator is available on macOS and Linux only.')
  }
  const result = await runProcess({
    program: 'pkexec',
    args: ['rm', '-rf', '--', trashPath],
    // Why: the polkit prompt waits on the user.
    timeoutMs: null
  })
  if (result.code !== null && PKEXEC_NOT_AUTHORIZED.has(result.code)) {
    throw new Error('Administrator authorization was cancelled or refused.')
  }
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || `pkexec exited with code ${result.code ?? 'unknown'}`)
  }
}

/** Deletes a failed removal's trash folder with administrator rights; the caller retries the removal to finish cleanup. */
export async function deleteFailedRemovalTrashAsAdmin(
  worktreeId: unknown
): Promise<AdminTrashRemovalResult> {
  try {
    if (typeof worktreeId !== 'string' || !worktreeId) {
      throw new Error('The workspace id is missing.')
    }
    const trashPath = await recordedTrashPath(worktreeId)
    if (trashPath) {
      await removeAsAdministrator(trashPath)
    }
    return { ok: true }
  } catch (error) {
    if (getErrorCode(error) === 'ENOENT') {
      return {
        ok: false,
        error: 'pkexec is not installed, so Orca cannot ask for administrator rights.'
      }
    }
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
