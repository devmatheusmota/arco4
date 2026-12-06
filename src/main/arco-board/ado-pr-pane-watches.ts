// The panes' Azure DevOps PR waits beside the board (<board>/ado-pr-pane-watches.json), so a wait
// made before a restart still fires after it.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  ADO_PR_PANE_WATCH_LIMITS,
  parseAdoPrPaneWatch,
  type AdoPrPaneWatch
} from '../../shared/arco-board/ado-pr-pane-watch'
import { createTaskId } from './task-id'

const FILE = 'ado-pr-pane-watches.json'

export class AdoPrPaneWatches {
  private readonly listeners = new Set<() => void>()
  private writing: Promise<void> = Promise.resolve()

  private constructor(
    private readonly file: string,
    private watches: AdoPrPaneWatch[]
  ) {}

  static async open(dir: string): Promise<AdoPrPaneWatches> {
    const file = join(dir, FILE)
    let raw: unknown = []
    try {
      raw = JSON.parse(await readFile(file, 'utf8'))
    } catch {
      raw = []
    }
    const watches = Array.isArray(raw)
      ? raw.flatMap((entry) => parseAdoPrPaneWatch(entry) ?? [])
      : []
    return new AdoPrPaneWatches(file, watches)
  }

  list(): readonly AdoPrPaneWatch[] {
    return this.watches
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** The same PR asked again from the same pane replaces the older wait. */
  add(watch: Omit<AdoPrPaneWatch, 'id'>): AdoPrPaneWatch | string {
    const same = (entry: AdoPrPaneWatch) =>
      entry.paneKey === watch.paneKey &&
      entry.ref.id === watch.ref.id &&
      entry.ref.org.toLowerCase() === watch.ref.org.toLowerCase()
    const others = this.watches.filter((entry) => !same(entry))
    if (
      others.filter((entry) => entry.paneKey === watch.paneKey).length >=
      ADO_PR_PANE_WATCH_LIMITS.perPane
    ) {
      return `esta pane já vigia ${ADO_PR_PANE_WATCH_LIMITS.perPane} PRs`
    }
    if (others.length >= ADO_PR_PANE_WATCH_LIMITS.total) {
      return `o Arco já vigia ${ADO_PR_PANE_WATCH_LIMITS.total} PRs para panes`
    }
    const created = { ...watch, id: createTaskId(() => false) }
    this.watches = [...others, created]
    this.changed()
    return created
  }

  remove(id: string): void {
    const kept = this.watches.filter((entry) => entry.id !== id)
    if (kept.length !== this.watches.length) {
      this.watches = kept
      this.changed()
    }
  }

  flush(): Promise<void> {
    return this.writing
  }

  private changed(): void {
    const text = `${JSON.stringify(this.watches)}\n`
    this.writing = this.writing
      .then(() => writeFile(this.file, text))
      .catch((error: unknown) => {
        console.error('[arco-board] the PR waits were not saved', error)
      })
    for (const listener of this.listeners) {
      listener()
    }
  }
}
