// First boot: put every imported Arco 3 project that exists on disk in Orca's sidebar, once.
// A marker keeps a project the user later removes from coming back.
import { access, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { ArcoBoard } from '../../arco-board/arco-board'
import type { OrcaRepoRuntime } from '../../arco-board/orca-project-bridge'

const SEED_MARKER = 'orca-sidebar-seeded.json'

export async function seedOrcaSidebarFromBoard(
  board: ArcoBoard,
  repos: OrcaRepoRuntime
): Promise<void> {
  const marker = join(dirname(board.projectsJsonPath), SEED_MARKER)
  const seeded = await access(marker).then(
    () => true,
    () => false
  )
  if (seeded) {
    return
  }
  const results: { id: string; name: string; ok: boolean }[] = []
  // Sequential keeps the Arco 3 order in the sidebar.
  for (const project of board.store.projects) {
    // The home folder still opens on demand (session_open); watching all of it from the sidebar costs too much.
    if (!project.defaultCwd || project.archived || resolve(project.defaultCwd) === homedir()) {
      continue
    }
    const ensured = await board.ensureOrcaProject(project.id, repos)
    results.push({ id: project.id, name: project.name, ok: ensured.ok })
  }
  await writeFile(marker, JSON.stringify({ seededAt: new Date().toISOString(), results }), {
    mode: 0o600
  })
}
