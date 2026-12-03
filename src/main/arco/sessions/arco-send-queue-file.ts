// send-queue.json: session_send's held messages on disk (0600), so a restart does not lose them.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { isRecord, parseJsonRecord, recordList, stringField } from '../arco-json'
import type { HeldLane } from './arco-send-queue'

function laneOf(record: Record<string, unknown>): HeldLane | null {
  const target = isRecord(record.target) ? record.target : null
  const paneKey = stringField(target, 'paneKey')
  const handle = stringField(target, 'handle')
  const ptyId = stringField(target, 'ptyId')
  const agent = stringField(target, 'agent')
  const texts = Array.isArray(record.texts)
    ? record.texts.filter((text): text is string => typeof text === 'string')
    : []
  if (!paneKey || !handle || !ptyId || !agent || texts.length === 0) {
    return null
  }
  return { target: { paneKey, handle, ptyId, agent }, texts }
}

/** The lanes a previous run left waiting; a missing or unreadable file means none. */
export async function readHeldLanes(file: string): Promise<HeldLane[]> {
  const record = parseJsonRecord(await readFile(file, 'utf8').catch(() => ''))
  return recordList(record?.lanes).flatMap((entry) => laneOf(entry) ?? [])
}

/** Writes the latest lanes in order; a write already queued takes the newest state with it. */
export function makeHeldLanesWriter(file: string): (lanes: HeldLane[]) => void {
  let latest: HeldLane[] = []
  let queued = false
  let writing = Promise.resolve()
  const write = async (): Promise<void> => {
    queued = false
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    const temp = `${file}.${process.pid}.tmp`
    await writeFile(temp, `${JSON.stringify({ lanes: latest })}\n`, { mode: 0o600 })
    await rename(temp, file)
  }
  return (lanes) => {
    latest = lanes
    if (queued) {
      return
    }
    queued = true
    writing = writing
      .then(write)
      .catch((error: unknown) => console.warn('[arco] could not save the held messages', error))
  }
}
