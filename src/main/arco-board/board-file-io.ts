// Async file I/O for the board's append-only files (journal, status history): appends land in call
// order without blocking the caller, one write in flight at a time, queued text batched into it.
import { open, readFile, type FileHandle } from 'node:fs/promises'

export async function readTextIfPresent(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

async function closeQuietly(handle: Promise<FileHandle> | null): Promise<void> {
  try {
    await (await handle)?.close()
  } catch {
    // An open that failed, or a handle already gone, has nothing left to release.
  }
}

export class OrderedFileAppender {
  private queued: string[] = []
  private draining: Promise<void> | null = null
  private handle: Promise<FileHandle> | null = null
  private inFlight: Promise<void> = Promise.resolve()

  constructor(
    private path: string,
    private readonly label: string
  ) {}

  append(text: string): void {
    this.queued.push(text)
    this.draining ??= this.drain()
  }

  private async drain(): Promise<void> {
    while (this.queued.length > 0) {
      const batch = this.queued.join('')
      this.queued = []
      const write = this.writeBatch(batch)
      this.inFlight = write
      await write
    }
    this.draining = null
  }

  private async writeBatch(batch: string): Promise<void> {
    this.handle ??= open(this.path, 'a')
    const handle = this.handle
    try {
      await (await handle).appendFile(batch, 'utf8')
    } catch (error) {
      console.error(`[arco-board] ${this.label} write failed:`, error)
      if (this.handle === handle) {
        this.handle = null
      }
      await closeQuietly(handle)
    }
  }

  /** Text appended from now on goes to `path`; a write already in flight finishes where it began. */
  async switchTo(path: string): Promise<void> {
    const previous = this.handle
    this.path = path
    this.handle = null
    await this.inFlight
    await closeQuietly(previous)
  }

  /** Resolves once everything appended so far is in the file. */
  async idle(): Promise<void> {
    while (this.draining) {
      await this.draining
    }
  }

  async close(): Promise<void> {
    await this.idle()
    const handle = this.handle
    this.handle = null
    await closeQuietly(handle)
  }
}
