// `orca front mail-wake`: Arco's Claude hook runs it with asyncRewake. It peeks this pane's
// orchestration mail without taking it and, for mail it has not announced yet, exits 2 with the
// usual notice: Claude wakes with it as a system reminder, and nothing is typed into its prompt.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CommandHandler } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'

const WAIT_SLICE_MS = 60_000
// Under the hook's 7-day timeout, so the waiter leaves on its own instead of being killed.
const LIFETIME_MS = 6.5 * 24 * 60 * 60 * 1000
const ANNOUNCED_RECHECK_MS = [5_000, 15_000, 30_000, 60_000]

type Waiter = { terminal: string; paneKey: string; claudeSession: string }
type PeekAnswer = { messages?: { id: string; read?: number }[] }

export const FRONT_MAIL_WAKE_HANDLERS: Record<string, CommandHandler> = {
  'front mail-wake': async ({ client }) => {
    const terminal = process.env.ORCA_TERMINAL_HANDLE?.trim()
    const paneKey = process.env.ORCA_PANE_KEY?.trim()
    const claudeSession = process.env.CLAUDE_CODE_SESSION_ID?.trim()
    if (!terminal || !paneKey || !claudeSession || client.isRemote) {
      return
    }
    const files = waiterFiles(claudeSession)
    if (!takeLock(files.lock)) {
      return
    }
    try {
      const fresh = await waitForFreshMail(client, { terminal, paneKey, claudeSession }, files.seen)
      if (fresh > 0) {
        process.stderr.write(mailNotice(fresh, terminal))
        process.exitCode = 2
      }
    } finally {
      releaseLock(files.lock)
    }
  }
}

/** The notice the mailbox would have typed, so agents and skills read it the same way. */
export function mailNotice(count: number, terminal: string): string {
  const noun = count === 1 ? 'message' : 'messages'
  return `You have ${count} orchestration ${noun}. Run \`orca orchestration check --terminal ${terminal}\`.\n`
}

async function waitForFreshMail(
  client: RuntimeClient,
  waiter: Waiter,
  seenFile: string
): Promise<number> {
  const deadline = Date.now() + LIFETIME_MS
  // The hook execs this from Claude: a new parent means that Claude is gone.
  const claudePid = process.ppid
  let recheck = 0
  while (Date.now() < deadline && process.ppid === claudePid) {
    const registered = await client
      .call<{ live: boolean }>('board.mailWake', {
        paneKey: waiter.paneKey,
        claudeSession: waiter.claudeSession
      })
      .catch(() => null)
    if (registered?.result.live === false) {
      return 0
    }
    const unread = registered ? await peekUnread(client, waiter, false) : null
    if (unread === null) {
      await sleep(ANNOUNCED_RECHECK_MS.at(-1) ?? WAIT_SLICE_MS)
      continue
    }
    const seen = readSeen(seenFile)
    const fresh = unread.filter((id) => !seen.has(id))
    // Only mail still unread stays recorded, so the file never outgrows the inbox.
    writeSeen(seenFile, unread)
    if (fresh.length > 0) {
      return unread.length
    }
    if (unread.length > 0) {
      // Announced and not read yet: wait for the agent's check instead of waking it again.
      await sleep(ANNOUNCED_RECHECK_MS[Math.min(recheck++, ANNOUNCED_RECHECK_MS.length - 1)])
      continue
    }
    recheck = 0
    await peekUnread(client, waiter, true)
  }
  return 0
}

async function peekUnread(
  client: RuntimeClient,
  waiter: Waiter,
  wait: boolean
): Promise<string[] | null> {
  try {
    const response = await client.call<PeekAnswer>('orchestration.check', {
      terminal: waiter.terminal,
      terminalPaneKey: waiter.paneKey,
      peek: true,
      unread: false,
      ...(wait ? { wait: true, timeoutMs: WAIT_SLICE_MS } : {})
    })
    return (response.result.messages ?? [])
      .filter((message) => message.read !== 1)
      .map((message) => message.id)
  } catch {
    return null
  }
}

function waiterFiles(claudeSession: string): { lock: string; seen: string } {
  const uid = typeof process.getuid === 'function' ? process.getuid() : 'user'
  const dir = join(tmpdir(), `arco-mail-wake-${uid}`)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const name = claudeSession.replace(/[^A-Za-z0-9_-]/g, '_')
  return { lock: join(dir, `${name}.pid`), seen: join(dir, `${name}.seen.json`) }
}

/** One waiter per Claude session: Stop starts one every turn, and a live one keeps the place. */
function takeLock(file: string): boolean {
  try {
    writeFileSync(file, String(process.pid), { flag: 'wx' })
    return true
  } catch {
    const holder = Number(readText(file))
    if (Number.isInteger(holder) && holder > 0 && holder !== process.pid && isAlive(holder)) {
      return false
    }
    writeFileSync(file, String(process.pid))
    return readText(file) === String(process.pid)
  }
}

function releaseLock(file: string): void {
  if (readText(file) === String(process.pid)) {
    rmSync(file, { force: true })
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

function readSeen(file: string): Set<string> {
  try {
    const ids: unknown = JSON.parse(readFileSync(file, 'utf8'))
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

function writeSeen(file: string, ids: readonly string[]): void {
  try {
    writeFileSync(file, JSON.stringify(ids))
  } catch {
    // A lost record only repeats one notice.
  }
}

function readText(file: string): string {
  try {
    return readFileSync(file, 'utf8').trim()
  } catch {
    return ''
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
