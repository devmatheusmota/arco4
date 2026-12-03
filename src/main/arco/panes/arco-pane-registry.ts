// Arco's own facts about panes, keyed by Orca's stable paneKey: the pa-N reference (a persisted
// counter, so a pane keeps its reference across restarts), the name and agent arco gave it, and the
// front name of a tab. Small and written synchronously, since a spawn needs the reference at once.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { arcoPaneRegistryFile } from '../arco-state'
import { formatPaneRef } from './arco-pane-ref'

// Four digits from the start: bare `3576` stays a valid reference, as in Arco 3.
const FIRST_REF = 1001

type PaneEntry = { ref: number; name?: string; agent?: string }
type TabEntry = { front?: string }
type Registry = {
  version: 1
  next: number
  panes: Record<string, PaneEntry>
  tabs: Record<string, TabEntry>
}

let cache: Registry | null = null

function emptyRegistry(): Registry {
  return { version: 1, next: FIRST_REF, panes: {}, tabs: {} }
}

function load(): Registry {
  if (cache) {
    return cache
  }
  const file = arcoPaneRegistryFile()
  let loaded = emptyRegistry()
  if (file) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<Registry>
      loaded = {
        version: 1,
        next: typeof parsed.next === 'number' ? parsed.next : FIRST_REF,
        panes: parsed.panes ?? {},
        tabs: parsed.tabs ?? {}
      }
    } catch {
      // Missing or unreadable: start a new counter rather than fail a spawn.
    }
  }
  cache = loaded
  return loaded
}

function save(registry: Registry): void {
  const file = arcoPaneRegistryFile()
  if (!file) {
    return
  }
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, `${JSON.stringify(registry)}\n`, { mode: 0o600 })
    renameSync(temp, file)
  } catch (error) {
    console.warn('[arco] could not save the pane registry', error)
  }
}

/** The pane's reference, allocated on first sight. */
export function arcoPaneRefFor(paneKey: string): string {
  const registry = load()
  const existing = registry.panes[paneKey]
  if (existing) {
    return formatPaneRef(existing.ref)
  }
  const ref = registry.next
  registry.next = ref + 1
  registry.panes[paneKey] = { ref }
  save(registry)
  return formatPaneRef(ref)
}

export function arcoPaneEntry(paneKey: string): Readonly<PaneEntry> | null {
  return load().panes[paneKey] ?? null
}

export function setArcoPaneFacts(paneKey: string, facts: { name?: string; agent?: string }): void {
  const registry = load()
  const entry = registry.panes[paneKey] ?? { ref: registry.next++ }
  registry.panes[paneKey] = {
    ...entry,
    ...(facts.name !== undefined ? { name: facts.name } : {}),
    ...(facts.agent !== undefined ? { agent: facts.agent } : {})
  }
  save(registry)
}

export function arcoTabFront(tabId: string): string | null {
  return load().tabs[tabId]?.front ?? null
}

export function setArcoTabFront(tabId: string, front: string): void {
  const registry = load()
  registry.tabs[tabId] = { ...registry.tabs[tabId], front }
  save(registry)
}

/** Test seam: forget the in-memory copy so the next read goes to disk. */
export function resetArcoPaneRegistryCache(): void {
  cache = null
}
