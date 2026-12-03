// Board persistence: a snapshot (board.json) plus append-only journal files of single-item writes.
// One edit appends one line (the changed task, ~5 KB) instead of rewriting the 4 MB board. A
// compaction moves later appends to a new journal file, writes the snapshot in the background and
// only then deletes the older files, so an edit that lands meanwhile is never lost.
import { mkdir, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { durableWriteTempPath, writeFileDurableIfCurrent } from '../filesystem/durable-file-write'
import { OrderedFileAppender, readTextIfPresent } from './board-file-io'
import {
  applyJournalOp,
  decodeSnapshot,
  emptyBoardState,
  encodeJournalLine,
  encodeSnapshot,
  type BoardState,
  type JournalOp
} from './board-snapshot-codec'

export const BOARD_SNAPSHOT_FILE = 'board.json'
const JOURNAL_FILE = /^board-journal-(\d+)\.jsonl$/
const COMPACT_AFTER_BYTES = 1024 * 1024
const COMPACT_AFTER_LINES = 500
const COMPACT_IDLE_MS = 2000

export function boardJournalFile(generation: number): string {
  return `board-journal-${generation}.jsonl`
}

export type BoardLoadReport = {
  snapshotSeq: number
  replayed: number
  skippedLines: number
  tornTail: boolean
}

async function journalGenerations(dir: string): Promise<number[]> {
  const generations = (await readdir(dir)).flatMap((name) => {
    const match = JOURNAL_FILE.exec(name)
    return match ? [Number(match[1])] : []
  })
  return generations.sort((a, b) => a - b)
}

export class BoardJournal {
  private seq = 0
  private snapshotSeq = 0
  private generation = 0
  private appender: OrderedFileAppender | null = null
  private journalBytes = 0
  private journalLines = 0
  private replaced = false
  private compaction: Promise<void> | null = null
  private compactTimer: ReturnType<typeof setTimeout> | null = null

  constructor(
    readonly dir: string,
    private readonly currentState: () => BoardState
  ) {}

  get snapshotPath(): string {
    return join(this.dir, BOARD_SNAPSHOT_FILE)
  }

  journalPath(generation: number): string {
    return join(this.dir, boardJournalFile(generation))
  }

  /** Snapshot plus every journal file in order; appends go to a new file, so a torn line stays inert. */
  async load(): Promise<{ state: BoardState; report: BoardLoadReport }> {
    await mkdir(this.dir, { recursive: true })
    const snapshot = await readTextIfPresent(this.snapshotPath)
    const { state, seq } =
      snapshot === null ? { state: emptyBoardState(), seq: 0 } : decodeSnapshot(snapshot)
    this.snapshotSeq = seq
    this.seq = seq
    const report: BoardLoadReport = {
      snapshotSeq: seq,
      replayed: 0,
      skippedLines: 0,
      tornTail: false
    }
    const generations = await journalGenerations(this.dir)
    for (const generation of generations) {
      const text = (await readTextIfPresent(this.journalPath(generation))) ?? ''
      report.tornTail ||= text.length > 0 && !text.endsWith('\n')
      for (const line of text.split('\n')) {
        if (!line) {
          continue
        }
        this.journalBytes += Buffer.byteLength(line, 'utf8') + 1
        this.journalLines += 1
        let entry: JournalOp & { seq?: number }
        try {
          entry = JSON.parse(line)
        } catch {
          report.skippedLines += 1
          continue
        }
        const entrySeq = typeof entry.seq === 'number' ? entry.seq : 0
        if (entrySeq <= seq) {
          continue
        }
        applyJournalOp(state, entry)
        report.replayed += 1
        this.seq = Math.max(this.seq, entrySeq)
      }
    }
    this.generation = (generations.at(-1) ?? 0) + 1
    this.appender = new OrderedFileAppender(this.journalPath(this.generation), 'board journal')
    if (this.journalLines > 0) {
      this.scheduleCompaction()
    }
    return { state, report }
  }

  /** Queues one change; it reaches the file within the same turn of the event loop or the next. */
  record(op: JournalOp): void {
    if (!this.appender) {
      throw new Error('board journal is not open')
    }
    const line = encodeJournalLine(++this.seq, op)
    this.appender.append(line)
    this.journalBytes += Buffer.byteLength(line, 'utf8')
    this.journalLines += 1
    if (this.journalBytes > COMPACT_AFTER_BYTES || this.journalLines > COMPACT_AFTER_LINES) {
      this.scheduleCompaction()
    }
  }

  scheduleCompaction(): void {
    if (this.compactTimer || !this.appender) {
      return
    }
    this.compactTimer = setTimeout(() => {
      this.compactTimer = null
      void this.compact().catch((error) => {
        console.error('[arco-board] journal compaction failed:', error)
      })
    }, COMPACT_IDLE_MS)
    this.compactTimer.unref?.()
  }

  /** Folds the journal into a fresh snapshot without blocking edits that land meanwhile. */
  compact(): Promise<void> {
    this.compaction ??= this.runCompaction().finally(() => {
      this.compaction = null
    })
    return this.compaction
  }

  /** The state was replaced outside the journal (bulk import): write it as the snapshot now. */
  async snapshotNow(): Promise<void> {
    this.seq += 1
    this.replaced = true
    await this.idle()
    await this.compact()
  }

  private async runCompaction(): Promise<void> {
    const appender = this.appender
    const seq = this.seq
    const needsSnapshot = this.replaced || seq > this.snapshotSeq
    if (!appender || (!needsSnapshot && this.journalLines === 0)) {
      return
    }
    // Same turn as reading `seq`: every later record() lands in the new file, which survives.
    const payload = needsSnapshot ? encodeSnapshot(this.currentState(), seq) : null
    const counted = { bytes: this.journalBytes, lines: this.journalLines }
    const retired = this.generation
    this.generation += 1
    this.replaced = false
    this.journalBytes = 0
    this.journalLines = 0
    const switched = appender.switchTo(this.journalPath(this.generation))
    try {
      if (payload !== null) {
        const published = await writeFileDurableIfCurrent(
          durableWriteTempPath(this.snapshotPath),
          this.snapshotPath,
          payload,
          () => this.snapshotSeq < seq
        )
        if (!published) {
          return
        }
        this.snapshotSeq = seq
      }
    } catch (error) {
      this.replaced ||= payload !== null
      this.journalBytes += counted.bytes
      this.journalLines += counted.lines
      throw error
    } finally {
      await switched
    }
    const stale = (await journalGenerations(this.dir)).filter((entry) => entry <= retired)
    await Promise.all(stale.map((entry) => rm(this.journalPath(entry), { force: true })))
  }

  /** Resolves once no compaction is in flight, so a bulk snapshot cannot race an older one. */
  async idle(): Promise<void> {
    while (this.compaction) {
      await this.compaction.catch(() => {})
    }
  }

  /** Resolves once every recorded change is in a file. */
  async written(): Promise<void> {
    await this.idle()
    await this.appender?.idle()
  }

  get journalSize(): { bytes: number; lines: number } {
    return { bytes: this.journalBytes, lines: this.journalLines }
  }

  async close(): Promise<void> {
    if (this.compactTimer) {
      clearTimeout(this.compactTimer)
      this.compactTimer = null
    }
    await this.idle()
    await this.appender?.close()
    this.appender = null
  }
}
