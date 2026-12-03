// Arco's own facts about panes, keyed by Orca's stable paneKey: the pa-N reference (a persisted
// counter, so a pane keeps its reference across restarts), the name and agent arco gave it, the
// front a tab of a project's own tree belongs to, and the name arco gave each front. Read once at
// startup; a spawn then gets its reference from memory, and every change is written behind it.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { arcoPaneRegistryFile } from '../arco-state'
import { isRecord, parseJsonRecord } from '../arco-json'
import { formatPaneRef } from './arco-pane-ref'

// Four digits from the start: bare `3576` stays a valid reference, as in Arco 3.
const FIRST_REF = 1001

type PaneEntry = { ref: number; name?: string; agent?: string }
type TabEntry = { front?: string }
type FrontEntry = { name?: string }
type Registry = {
  version: 1
  next: number
  panes: Record<string, PaneEntry>
  tabs: Record<string, TabEntry>
  fronts: Record<string, FrontEntry>
}

function emptyRegistry(): Registry {
  return { version: 1, next: FIRST_REF, panes: {}, tabs: {}, fronts: {} }
}

let registry: Registry = emptyRegistry()
let writeQueued = false
let writing: Promise<void> = Promise.resolve()

const optionalText = (value: unknown, key: string): Record<string, string> =>
  typeof value === 'string' ? { [key]: value } : {}

function entriesOf<T>(
  value: unknown,
  read: (entry: Record<string, unknown>) => T | null
): Record<string, T> {
  const out: Record<string, T> = {}
  if (!isRecord(value)) {
    return out
  }
  for (const [key, entry] of Object.entries(value)) {
    const parsed = isRecord(entry) ? read(entry) : null
    if (parsed) {
      out[key] = parsed
    }
  }
  return out
}

function fromRecord(record: Record<string, unknown>): Registry {
  const panes = entriesOf<PaneEntry>(record.panes, (entry) =>
    typeof entry.ref === 'number'
      ? {
          ref: entry.ref,
          ...optionalText(entry.name, 'name'),
          ...optionalText(entry.agent, 'agent')
        }
      : null
  )
  const highest = Math.max(FIRST_REF - 1, ...Object.values(panes).map((pane) => pane.ref))
  const next = typeof record.next === 'number' ? record.next : FIRST_REF
  return {
    version: 1,
    // Never hand out a reference a known pane already holds.
    next: Math.max(next, highest + 1),
    panes,
    tabs: entriesOf<TabEntry>(record.tabs, (entry) => optionalText(entry.front, 'front')),
    fronts: entriesOf<FrontEntry>(record.fronts, (entry) => optionalText(entry.name, 'name'))
  }
}

/** Reads the registry from disk; missing or unreadable starts a new counter rather than fail. */
export async function loadArcoPaneRegistry(): Promise<void> {
  const file = arcoPaneRegistryFile()
  const record = file ? parseJsonRecord(await readFile(file, 'utf8').catch(() => '')) : null
  registry = record ? fromRecord(record) : emptyRegistry()
}

async function writeRegistry(file: string): Promise<void> {
  writeQueued = false
  await mkdir(dirname(file), { recursive: true, mode: 0o700 })
  const temp = `${file}.${process.pid}.tmp`
  await writeFile(temp, `${JSON.stringify(registry)}\n`, { mode: 0o600 })
  await rename(temp, file)
}

function save(): void {
  const file = arcoPaneRegistryFile()
  // A write already queued takes the latest state with it.
  if (!file || writeQueued) {
    return
  }
  writeQueued = true
  writing = writing
    .then(() => writeRegistry(file))
    .catch((error: unknown) => console.warn('[arco] could not save the pane registry', error))
}

/** Resolves once every change made so far is on disk. */
export function arcoPaneRegistryWritten(): Promise<void> {
  return writing
}

/** The pane's reference, allocated on first sight. */
export function arcoPaneRefFor(paneKey: string): string {
  const existing = registry.panes[paneKey]
  if (existing) {
    return formatPaneRef(existing.ref)
  }
  const ref = registry.next
  registry.next = ref + 1
  registry.panes[paneKey] = { ref }
  save()
  return formatPaneRef(ref)
}

export function arcoPaneEntry(paneKey: string): Readonly<PaneEntry> | null {
  return registry.panes[paneKey] ?? null
}

export function setArcoPaneFacts(paneKey: string, facts: { name?: string; agent?: string }): void {
  const entry = registry.panes[paneKey] ?? { ref: registry.next++ }
  registry.panes[paneKey] = {
    ...entry,
    ...(facts.name !== undefined ? { name: facts.name } : {}),
    ...(facts.agent !== undefined ? { agent: facts.agent } : {})
  }
  save()
}

/** The front id a tab joined, when arco opened it into a front other than its own. */
export function arcoTabFront(tabId: string): string | null {
  return registry.tabs[tabId]?.front ?? null
}

export function setArcoTabFront(tabId: string, frontId: string): void {
  registry.tabs[tabId] = { ...registry.tabs[tabId], front: frontId }
  save()
}

export function arcoFrontName(frontId: string): string | null {
  return registry.fronts[frontId]?.name ?? null
}

export function setArcoFrontName(frontId: string, name: string): void {
  registry.fronts[frontId] = { ...registry.fronts[frontId], name }
  save()
}

/** Drops a closed front and the tabs that joined it. */
export function forgetArcoFront(frontId: string, tabIds: readonly string[]): void {
  delete registry.fronts[frontId]
  for (const tabId of tabIds) {
    delete registry.tabs[tabId]
  }
  save()
}
