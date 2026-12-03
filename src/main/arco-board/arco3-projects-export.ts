// The board in Arco 3's projects.json format, for readers that open that file directly
// (~/.claude/scripts/board reads projects[].id/name/defaultCwd/archived; the CLI's offline
// listing reads todos). Panes get its path as ARCO_PROJECTS_JSON. Rewritten at most once a second.
import { join } from 'node:path'
import { AtomicSnapshotWriter } from '../persistence/atomic-snapshot-writer'
import type { BoardProject } from '../../shared/arco-board/task-types'
import { encodeItems } from './board-snapshot-codec'
import type { BoardStore } from './board-store'

export const ARCO3_EXPORT_FILE = 'projects.json'
/** Schema version Arco 3 v3.22 writes (CURRENT_PROJECTS_VERSION). */
const ARCO3_PROJECTS_VERSION = 13
const EXPORT_THROTTLE_MS = 1000

function arco3Project(project: BoardProject): Record<string, unknown> {
  return {
    id: project.id,
    name: project.name,
    mode: 'standard',
    ...(project.color ? { color: project.color } : {}),
    defaultCwd: project.defaultCwd ?? '',
    terminals: [],
    collapsed: false,
    createdAt: project.createdAt,
    ...(project.archived ? { archived: true } : {})
  }
}

export function encodeArco3ProjectsFile(store: BoardStore): string {
  const { projects, todos, meta } = store
  const active = projects.find((project) => project.id === meta.activeProjectId) ?? projects[0]
  const preferences = {
    adoOrg: meta.adoDefaults?.org ?? '',
    adoProject: meta.adoDefaults?.project ?? ''
  }
  return (
    `{"version":${ARCO3_PROJECTS_VERSION},` +
    `"projectOrder":${JSON.stringify(projects.map((project) => project.id))},` +
    `"projects":${JSON.stringify(projects.map(arco3Project))},` +
    `"todos":${encodeItems(todos)},` +
    `${active ? `"activeProjectId":${JSON.stringify(active.id)},` : ''}` +
    `"preferences":${JSON.stringify(preferences)},"cliPaths":{},"generatedBy":"Arco 4"}\n`
  )
}

export class Arco3ProjectsExport {
  private readonly writer: AtomicSnapshotWriter
  private timer: ReturnType<typeof setTimeout> | null = null
  private unsubscribe: (() => void) | null = null

  constructor(
    private readonly store: BoardStore,
    readonly path: string = join(store.dir, ARCO3_EXPORT_FILE)
  ) {
    this.writer = new AtomicSnapshotWriter(() => this.path, { skipUnchanged: true })
  }

  /** Writes now, then again after every change (throttled). */
  start(): Promise<void> {
    this.unsubscribe = this.store.subscribe(() => this.schedule())
    return this.write()
  }

  private schedule(): void {
    if (this.timer) {
      return
    }
    this.timer = setTimeout(() => {
      this.timer = null
      void this.write()
    }, EXPORT_THROTTLE_MS)
    this.timer.unref?.()
  }

  write(): Promise<void> {
    return this.writer
      .write(() => encodeArco3ProjectsFile(this.store))
      .catch((error) => {
        console.error('[arco-board] projects.json export failed:', error)
      })
  }

  /** Quit path: whatever changed since the last write lands before the process exits. */
  flushSync(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.writer.writeSync(() => encodeArco3ProjectsFile(this.store))
  }

  async close(): Promise<void> {
    this.unsubscribe?.()
    this.unsubscribe = null
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
      await this.write()
    }
    await this.writer.waitForPendingWrite()
    this.writer.close()
  }
}
