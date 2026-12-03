// Board persistence: a snapshot (board.json) plus an append-only journal of single-item writes.
// One edit appends one line (the changed task, ~5 KB) instead of rewriting the 4 MB board;
// the journal folds into a new snapshot in the background once it grows.
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  truncateSync,
  writeFileSync,
  writeSync
} from 'node:fs'
import { join } from 'node:path'
import {
  durableWriteTempPath,
  writeFileDurableIfCurrent,
  writeFileDurableSync
} from '../filesystem/durable-file-write'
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
export const BOARD_JOURNAL_FILE = 'board-journal.jsonl'
const COMPACT_AFTER_BYTES = 1024 * 1024
const COMPACT_AFTER_LINES = 500
const COMPACT_IDLE_MS = 2000

export type BoardLoadReport = {
  snapshotSeq: number
  replayed: number
  skippedLines: number
  tornTail: boolean
}

function writeFully(fd: number, text: string): void {
  const buffer = Buffer.from(text, 'utf8')
  let offset = 0
  while (offset < buffer.length) {
    offset += writeSync(fd, buffer, offset, buffer.length - offset)
  }
}

export class BoardJournal {
  private seq = 0
  private snapshotSeq = 0
  private fd: number | null = null
  private journalBytes = 0
  private journalLines = 0
  private pendingDuringCompaction: string[] | null = null
  private compaction: Promise<void> | null = null
  private compactTimer: ReturnType<typeof setTimeout> | null = null

  constructor(
    readonly dir: string,
    private readonly currentState: () => BoardState
  ) {}

  get snapshotPath(): string {
    return join(this.dir, BOARD_SNAPSHOT_FILE)
  }

  get journalPath(): string {
    return join(this.dir, BOARD_JOURNAL_FILE)
  }

  /** Reads snapshot + journal; drops a torn last line so the next append starts clean. */
  load(): { state: BoardState; report: BoardLoadReport } {
    mkdirSync(this.dir, { recursive: true })
    let state = emptyBoardState()
    let seq = 0
    if (existsSync(this.snapshotPath)) {
      ;({ state, seq } = decodeSnapshot(readFileSync(this.snapshotPath, 'utf8')))
    }
    this.snapshotSeq = seq
    this.seq = seq
    const report: BoardLoadReport = {
      snapshotSeq: seq,
      replayed: 0,
      skippedLines: 0,
      tornTail: false
    }
    const text = existsSync(this.journalPath) ? readFileSync(this.journalPath, 'utf8') : ''
    const complete = text.endsWith('\n') ? text : text.slice(0, text.lastIndexOf('\n') + 1)
    if (complete.length !== text.length) {
      report.tornTail = true
      truncateSync(this.journalPath, Buffer.byteLength(complete, 'utf8'))
    }
    const lines = complete.split('\n').filter(Boolean)
    for (const line of lines) {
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
    this.journalBytes = Buffer.byteLength(complete, 'utf8')
    this.journalLines = lines.length
    this.fd = openSync(this.journalPath, 'a')
    if (this.journalLines > 0) {
      this.scheduleCompaction()
    }
    return { state, report }
  }

  /** Appends one change. Synchronous on purpose: a returned write is already in the file. */
  record(op: JournalOp): void {
    if (this.fd === null) {
      throw new Error('board journal is not open')
    }
    const line = encodeJournalLine(++this.seq, op)
    writeFully(this.fd, line)
    this.pendingDuringCompaction?.push(line)
    this.journalBytes += Buffer.byteLength(line, 'utf8')
    this.journalLines += 1
    if (this.journalBytes > COMPACT_AFTER_BYTES || this.journalLines > COMPACT_AFTER_LINES) {
      this.scheduleCompaction()
    }
  }

  scheduleCompaction(): void {
    if (this.compactTimer || this.fd === null) {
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

  private async runCompaction(): Promise<void> {
    const seq = this.seq
    if (seq === this.snapshotSeq && this.journalLines === 0) {
      return
    }
    const payload = encodeSnapshot(this.currentState(), seq)
    this.pendingDuringCompaction = []
    let renamed = false
    try {
      renamed = await writeFileDurableIfCurrent(
        durableWriteTempPath(this.snapshotPath),
        this.snapshotPath,
        payload,
        () => this.snapshotSeq < seq
      )
    } finally {
      const pending = this.pendingDuringCompaction ?? []
      this.pendingDuringCompaction = null
      if (renamed) {
        this.snapshotSeq = seq
        if (this.fd !== null) {
          this.rotateJournal(pending)
        }
      }
    }
  }

  /** Whole board in one synchronous write: after a bulk import, and for tests. */
  writeSnapshotSync(): void {
    const seq = this.seq
    writeFileDurableSync(
      durableWriteTempPath(this.snapshotPath),
      this.snapshotPath,
      encodeSnapshot(this.currentState(), seq)
    )
    this.snapshotSeq = seq
    // An in-flight compaction may still publish an older snapshot; its rotation keeps what follows it.
    if (!this.compaction && this.fd !== null) {
      this.rotateJournal([])
    }
  }

  private rotateJournal(keep: string[]): void {
    const tmp = durableWriteTempPath(this.journalPath)
    const text = keep.join('')
    writeFileSync(tmp, text, 'utf8')
    if (this.fd !== null) {
      closeSync(this.fd)
    }
    renameSync(tmp, this.journalPath)
    this.fd = openSync(this.journalPath, 'a')
    this.journalBytes = Buffer.byteLength(text, 'utf8')
    this.journalLines = keep.length
  }

  /** Resolves once no compaction is in flight, so a bulk snapshot cannot race an older one. */
  async idle(): Promise<void> {
    while (this.compaction) {
      await this.compaction.catch(() => {})
    }
  }

  get journalSize(): { bytes: number; lines: number } {
    return { bytes: this.journalBytes, lines: this.journalLines }
  }

  async close(): Promise<void> {
    if (this.compactTimer) {
      clearTimeout(this.compactTimer)
      this.compactTimer = null
    }
    await this.compaction?.catch(() => {})
    if (this.fd !== null) {
      closeSync(this.fd)
      this.fd = null
    }
  }
}
