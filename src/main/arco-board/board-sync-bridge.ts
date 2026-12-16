// The board's Sync button runs the user's `arco-sync.service` once, through systemd: the unit holds
// the command, folder and log, a second start joins the run in flight, and the run outlives the app.
import { open, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { runProcess } from '@orca/process-host'
import type { ArcoBoardSyncState } from '../../shared/arco-board/board-sync-state'
import { removeChromiumDisabledSessionBus } from '../pty/shell-startup/chromium-session-bus-env'

const UNIT = 'arco-sync.service'
const SHOW_TIMEOUT_MS = 5_000
// The unit stops a run at 30 minutes; the client waiting on it gives up a little later.
const RUN_TIMEOUT_MS = 35 * 60_000
const LOG_TAIL_BYTES = 64 * 1024
// The unit echoes `=== <ISO time>` before each run; the log's last one is the last run.
const RUN_MARKER = /^=== (\S+)$/
// The marker is written a moment after systemd starts the run.
const MARKER_SLACK_MS = 60_000
const RUNNING_STATES = new Set(['activating', 'active', 'reloading', 'deactivating'])

let inflight: Promise<ArcoBoardSyncState> | null = null

function systemctl(args: string[], timeoutMs: number): ReturnType<typeof runProcess> {
  // systemctl finds the user manager through $XDG_RUNTIME_DIR/bus once Chromium's no-bus marker is gone.
  const env = { ...process.env }
  removeChromiumDisabledSessionBus(env)
  env.XDG_RUNTIME_DIR ??= `/run/user/${process.getuid?.() ?? ''}`
  return runProcess({
    program: 'systemctl',
    args: ['--user', ...args],
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeoutMs
  })
}

function unixMs(value: string | undefined): number | null {
  const seconds = Number(value?.replace(/^@/, ''))
  return value && Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null
}

/** Where the unit appends its output (`StandardOutput=append:%h/...`); null when it logs elsewhere. */
async function unitLogPath(fragmentPath: string | undefined): Promise<string | null> {
  if (!fragmentPath) {
    return null
  }
  const unit = await readFile(fragmentPath, 'utf8').catch(() => '')
  const path = /^StandardOutput=(?:append|file):(.+)$/m.exec(unit)?.[1]?.trim()
  return path ? path.replaceAll('%h', homedir()) : null
}

type LoggedRun = { startedAt: number | null; lastLine: string | null }

/** The last run the log holds: when it started and the last line it wrote. */
async function lastLoggedRun(logPath: string | null): Promise<LoggedRun | null> {
  const info = logPath ? await stat(logPath).catch(() => null) : null
  if (!logPath || !info) {
    return null
  }
  const file = await open(logPath, 'r')
  try {
    const length = Math.min(info.size, LOG_TAIL_BYTES)
    const { buffer } = await file.read(Buffer.alloc(length), 0, length, info.size - length)
    const lines = buffer
      .toString('utf8')
      .split('\n')
      .map((line) => line.trim())
    const markerAt = lines.findLastIndex((line) => RUN_MARKER.test(line))
    if (markerAt === -1) {
      return null
    }
    const startedAt = Date.parse(RUN_MARKER.exec(lines[markerAt])?.[1] ?? '')
    return {
      startedAt: Number.isNaN(startedAt) ? null : startedAt,
      lastLine:
        lines
          .slice(markerAt + 1)
          .findLast((line) => line !== '')
          ?.slice(0, 300) ?? null
    }
  } finally {
    await file.close()
  }
}

const FAILURE_REASONS: Record<string, string> = {
  timeout: 'passou do tempo limite e foi parado',
  signal: 'foi interrompido',
  'core-dump': 'foi interrompido'
}

function failureReason(result: string | undefined, exitStatus: string | undefined): string {
  if (result === 'exit-code') {
    return `saiu com o código ${exitStatus ?? '?'}`
  }
  return (
    (result && FAILURE_REASONS[result]) ?? `o systemd recusou (${result || 'sem motivo informado'})`
  )
}

export async function readBoardSync(): Promise<ArcoBoardSyncState> {
  if (process.platform !== 'linux') {
    return { status: 'unavailable' }
  }
  const show = await systemctl(
    [
      'show',
      UNIT,
      '--timestamp=unix',
      '--property=LoadState,ActiveState,Result,ExecMainStatus,FragmentPath,ExecMainStartTimestamp'
    ],
    SHOW_TIMEOUT_MS
  ).catch(() => null)
  if (!show || show.code !== 0 || show.timedOut) {
    return { status: 'unavailable' }
  }
  const unit = new Map(
    show.stdout
      .split('\n')
      .map((line) => line.split('='))
      .filter((parts) => parts.length >= 2)
      .map(([key, ...value]) => [key, value.join('=')] as const)
  )
  if (unit.get('LoadState') !== 'loaded') {
    return { status: 'unavailable' }
  }
  const startedAt = unixMs(unit.get('ExecMainStartTimestamp'))
  if (inflight || RUNNING_STATES.has(unit.get('ActiveState') ?? '')) {
    return { status: 'running', startedAt }
  }
  // An inactive unit nobody references is unloaded with its times, so the last run is read from the log.
  const logged = await unitLogPath(unit.get('FragmentPath'))
    .then(lastLoggedRun)
    .catch(() => null)
  if (unit.get('ActiveState') !== 'failed') {
    return { status: 'idle', lastRunAt: logged?.startedAt ?? null }
  }
  // A run that failed before its marker leaves the previous run's lines at the end of the log.
  const ownLog =
    logged &&
    (startedAt === null ||
      (logged.startedAt !== null && logged.startedAt >= startedAt - MARKER_SLACK_MS))
  return {
    status: 'failed',
    lastRunAt: startedAt ?? logged?.startedAt ?? null,
    error:
      (ownLog ? logged.lastLine : null) ??
      failureReason(unit.get('Result'), unit.get('ExecMainStatus'))
  }
}

/** Starts a run, or waits on the one in flight; `onEnd` gets the state once it ends. */
export async function startBoardSync(
  onEnd: (state: ArcoBoardSyncState) => void
): Promise<ArcoBoardSyncState> {
  const before = await readBoardSync()
  if (before.status === 'unavailable') {
    return before
  }
  if (!inflight) {
    // A oneshot's `start` returns when the run ends; a start while one runs waits on that same run.
    inflight = systemctl(['start', UNIT], RUN_TIMEOUT_MS)
      .catch(() => null)
      .then(() => {
        inflight = null
        return readBoardSync()
      })
    void inflight.then(onEnd)
  }
  return before.status === 'running' ? before : { status: 'running', startedAt: Date.now() }
}
