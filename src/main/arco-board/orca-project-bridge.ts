// Board project (Arco 3 id, name, directory) <-> Orca repo. session_open needs the Orca repo
// for a project name; ensureOrcaProject registers the directory through Orca's own addRepo
// once and records the repo id on the board project (orcaRepoId).
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { BoardProject } from '../../shared/arco-board/task-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { findProject, sameCwd } from './board-project-resolution'
import type { BoardStore } from './board-store'

/** The slice of OrcaRuntimeService this needs (runtime.listVisibleRepos / runtime.addRepo). */
export type OrcaRepoRuntime = {
  listVisibleRepos(): readonly { id: string; path: string }[]
  addRepo(
    path: string,
    kind: 'git' | 'folder',
    executionHostId?: null,
    displayName?: string
  ): Promise<{ id: string; path: string }>
}

// Compile-time proof that the real runtime fits, so the integration is a plain argument.
export const orcaRuntimeFits = (runtime: OrcaRuntimeService): OrcaRepoRuntime => runtime

export type DirectoryProbe = {
  isDirectory(path: string): Promise<boolean>
  isGitCheckout(path: string): Promise<boolean>
}

async function statOrNull(path: string) {
  try {
    return await stat(path)
  } catch {
    return null
  }
}

const diskProbe: DirectoryProbe = {
  isDirectory: async (path) => (await statOrNull(path))?.isDirectory() === true,
  // `.git` is a directory in a clone and a file in a linked worktree.
  isGitCheckout: async (path) => (await statOrNull(join(path, '.git'))) !== null
}

/** A folder project has no worktrees: its fronts are tabs on the folder itself. */
export function isGitCheckout(path: string): Promise<boolean> {
  return diskProbe.isGitCheckout(path)
}

export type EnsuredOrcaProject =
  | { ok: true; project: BoardProject; repoId: string; path: string; created: boolean }
  | { ok: false; message: string }

const inFlight = new Map<string, Promise<EnsuredOrcaProject>>()

function remember(store: BoardStore, project: BoardProject, repoId: string): BoardProject {
  return project.orcaRepoId === repoId
    ? project
    : store.putProject({ ...project, orcaRepoId: repoId })
}

async function ensure(
  store: BoardStore,
  project: BoardProject,
  runtime: OrcaRepoRuntime,
  probe: DirectoryProbe
): Promise<EnsuredOrcaProject> {
  const path = project.defaultCwd?.trim()
  if (!path) {
    return { ok: false, message: `O projeto "${project.name}" não tem diretório.` }
  }
  const repos = runtime.listVisibleRepos()
  const known =
    repos.find((repo) => repo.id === project.orcaRepoId) ??
    repos.find((repo) => sameCwd(repo.path, path))
  if (known) {
    return {
      ok: true,
      project: remember(store, project, known.id),
      repoId: known.id,
      path,
      created: false
    }
  }
  if (!(await probe.isDirectory(path))) {
    return {
      ok: false,
      message: `O diretório ${path} do projeto "${project.name}" não existe neste disco.`
    }
  }
  // addRepo reuses a registration it already has (hidden repos included), so a retry never doubles.
  const kind = (await probe.isGitCheckout(path)) ? 'git' : 'folder'
  const repo = await runtime.addRepo(path, kind, undefined, project.name)
  const current = store.projects.find((entry) => entry.id === project.id) ?? project
  return {
    ok: true,
    project: remember(store, current, repo.id),
    repoId: repo.id,
    path,
    created: true
  }
}

export type EnsuredOrcaFolder =
  | { ok: true; repoId: string; path: string }
  | { ok: false; message: string }

/** A directory no board project names (his home folder): the Orca repo for it, added once. */
export async function ensureOrcaFolder(
  path: string,
  displayName: string,
  runtime: OrcaRepoRuntime,
  probe: DirectoryProbe = diskProbe
): Promise<EnsuredOrcaFolder> {
  const known = runtime.listVisibleRepos().find((repo) => sameCwd(repo.path, path))
  if (known) {
    return { ok: true, repoId: known.id, path }
  }
  if (!(await probe.isDirectory(path))) {
    return { ok: false, message: `O diretório ${path} não existe neste disco.` }
  }
  try {
    const kind = (await probe.isGitCheckout(path)) ? 'git' : 'folder'
    const repo = await runtime.addRepo(path, kind, undefined, displayName)
    return { ok: true, repoId: repo.id, path }
  } catch (error) {
    return {
      ok: false,
      message: `Não consegui adicionar ${path} ao Arco 4: ${String(error instanceof Error ? error.message : error).slice(0, 160)}`
    }
  }
}

/** `ref` is a board project name, id or id prefix (same rules as `--project`). */
export function ensureOrcaProject(
  store: BoardStore,
  ref: string,
  runtime: OrcaRepoRuntime,
  probe: DirectoryProbe = diskProbe
): Promise<EnsuredOrcaProject> {
  const found = findProject(store.projects, ref.trim())
  if ('error' in found) {
    return Promise.resolve({ ok: false, message: found.error })
  }
  const pending = inFlight.get(found.project.id)
  if (pending) {
    return pending
  }
  const run = ensure(store, found.project, runtime, probe)
    .catch((error): EnsuredOrcaProject => ({
      ok: false,
      message: `Não consegui adicionar ${found.project.defaultCwd} ao Arco 4: ${String(error?.message ?? error).slice(0, 160)}`
    }))
    .finally(() => inFlight.delete(found.project.id))
  inFlight.set(found.project.id, run)
  return run
}
