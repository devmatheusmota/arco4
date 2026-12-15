// The approval queue beside the board (<board>/approvals.json): pending asks survive a restart, and
// the newest answered ones stay a while so an agent can read what happened to its ask.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  ArcoApprovalDecision,
  ArcoApprovalRequest
} from '../../shared/arco-board/approval-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { createTaskId, SHORT_ID_LENGTH } from './task-id'

const FILE = 'approvals.json'
const ANSWERED_KEPT = 50

export type ApprovalAsk = Pick<
  ArcoApprovalRequest,
  'front' | 'taskId' | 'taskTitle' | 'action' | 'destination' | 'text' | 'copyable' | 'html'
>

function parseRequest(raw: unknown): ArcoApprovalRequest | null {
  if (!isJsonRecord(raw) || !isJsonRecord(raw.front)) {
    return null
  }
  const { id, createdAt, action, destination, text, status } = raw
  const worktreeId = raw.front.worktreeId
  if (
    typeof id !== 'string' ||
    typeof createdAt !== 'number' ||
    typeof worktreeId !== 'string' ||
    typeof action !== 'string' ||
    typeof destination !== 'string' ||
    typeof text !== 'string'
  ) {
    return null
  }
  const known = ['pending', 'approved', 'edited', 'copied', 'refused', 'withdrawn'] as const
  const nullableText = (value: unknown) => (typeof value === 'string' ? value : null)
  return {
    id,
    createdAt,
    front: { worktreeId, paneKey: nullableText(raw.front.paneKey) },
    taskId: nullableText(raw.taskId),
    taskTitle: nullableText(raw.taskTitle),
    action,
    destination,
    text,
    copyable: raw.copyable === true,
    html: nullableText(raw.html),
    status: known.find((entry) => entry === status) ?? 'withdrawn',
    answeredAt: typeof raw.answeredAt === 'number' ? raw.answeredAt : null,
    answerText: nullableText(raw.answerText)
  }
}

export class ApprovalQueue {
  private readonly listeners = new Set<(request: ArcoApprovalRequest) => void>()
  private writing: Promise<void> = Promise.resolve()

  private constructor(
    private readonly file: string,
    private requests: ArcoApprovalRequest[]
  ) {}

  static async open(dir: string): Promise<ApprovalQueue> {
    const file = join(dir, FILE)
    let raw: unknown = []
    try {
      raw = JSON.parse(await readFile(file, 'utf8'))
    } catch {
      raw = []
    }
    const requests = Array.isArray(raw) ? raw.flatMap((entry) => parseRequest(entry) ?? []) : []
    return new ApprovalQueue(file, requests)
  }

  get pending(): ArcoApprovalRequest[] {
    return this.requests.filter((request) => request.status === 'pending')
  }

  /** By id or its short form, as `orca todo ask` prints it. */
  find(ref: string): ArcoApprovalRequest | null {
    const wanted = ref.trim()
    return (
      this.requests.find(
        (request) => request.id === wanted || request.id.slice(0, SHORT_ID_LENGTH) === wanted
      ) ?? null
    )
  }

  subscribe(listener: (request: ArcoApprovalRequest) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  ask(ask: ApprovalAsk): ArcoApprovalRequest {
    const request: ArcoApprovalRequest = {
      ...ask,
      id: createTaskId((short) => this.requests.some((entry) => entry.id.startsWith(short))),
      createdAt: Date.now(),
      status: 'pending',
      answeredAt: null,
      answerText: null
    }
    this.requests.push(request)
    this.changed(request)
    return request
  }

  /** Null when the ask is unknown or already closed: an answer counts once. */
  answer(decision: ArcoApprovalDecision): ArcoApprovalRequest | null {
    switch (decision.decision) {
      case 'approve':
        return this.close(decision.id, 'approved', null)
      case 'edit':
        return this.close(decision.id, 'edited', decision.text)
      case 'copy':
        // Only an ask made with --copy offers it: a merge has nothing to copy.
        return this.find(decision.id)?.copyable
          ? this.close(decision.id, 'copied', decision.text ?? null)
          : null
      case 'refuse':
        return this.close(decision.id, 'refused', decision.note || null)
      case 'discard':
        return this.close(decision.id, decision.copy ? 'copied' : 'withdrawn', null)
    }
  }

  withdraw(ref: string): ArcoApprovalRequest | null {
    return this.close(ref, 'withdrawn', null)
  }

  private close(
    ref: string,
    status: ArcoApprovalRequest['status'],
    answerText: string | null
  ): ArcoApprovalRequest | null {
    const found = this.find(ref)
    if (!found || found.status !== 'pending') {
      return null
    }
    const closed = { ...found, status, answerText, answeredAt: Date.now() }
    this.requests = this.requests.map((request) => (request.id === found.id ? closed : request))
    this.changed(closed)
    return closed
  }

  private changed(request: ArcoApprovalRequest): void {
    const answered = this.requests.filter((entry) => entry.status !== 'pending')
    const dropped = new Set(answered.slice(0, -ANSWERED_KEPT).map((entry) => entry.id))
    this.requests = this.requests.filter((entry) => !dropped.has(entry.id))
    const snapshot = `${JSON.stringify(this.requests, null, 1)}\n`
    this.writing = this.writing
      .then(() => writeFile(this.file, snapshot))
      .catch((error: unknown) => console.error('[arco-board] approvals.json write failed', error))
    for (const listener of this.listeners) {
      listener(request)
    }
  }

  /** On quit: the last write lands before the process goes. */
  flush(): Promise<void> {
    return this.writing
  }
}
