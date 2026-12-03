import type {
  ClaudeProjectAccountUsage,
  ProviderRateLimits,
  RateLimitWindow,
  UsageRateLimitFailureKind
} from '../../shared/agent-usage/rate-limits/rate-limit-types'
import { abortSignalWithTimeout } from '../lib/abort-signal-with-timeout'
import { getMainHttpClient } from '../network/http-client'
import { mapClaudeUsageWindow } from '../rate-limits/providers/claude/claude-usage-window'
import type { ClaudeProjectAccountUsageSource } from '../rate-limits/service/service-types'

// A `claude setup-token` token carries the inference scope only, so the OAuth usage endpoint
// refuses it. Every inference response, a 429 at the limit included, carries the
// `anthropic-ratelimit-unified-*` headers instead: the share of the 5-hour and 7-day windows
// used and when each resets. One single-token request to the cheapest model reads them; it is
// billed to the account, and sent while the account is idle it opens a new 5-hour window.
const PROBE_URL = 'https://api.anthropic.com/v1/messages'
const PROBE_MODEL = 'claude-haiku-4-5'
const PROBE_TIMEOUT_MS = 15_000
const SESSION_WINDOW_MINUTES = 300
const WEEKLY_WINDOW_MINUTES = 10_080

/** Least time between two automatic reads of one account, whatever the poll interval is. */
export const CLAUDE_PROJECT_USAGE_AUTOMATIC_FLOOR_MS = 5 * 60_000
/** A refresh the user asks for still waits this long after the account's last read. */
export const CLAUDE_PROJECT_USAGE_FORCED_FLOOR_MS = 60_000

type HeaderReader = Pick<Headers, 'get'>
type ProbeFetch = (url: string, init: RequestInit) => Promise<Response>

function unifiedWindow(
  headers: HeaderReader,
  name: '5h' | '7d',
  windowMinutes: number
): RateLimitWindow | null {
  const raw = headers.get(`anthropic-ratelimit-unified-${name}-utilization`)
  const fraction = raw === null ? Number.NaN : Number.parseFloat(raw)
  if (!Number.isFinite(fraction)) {
    return null
  }
  const resetSeconds = Number(headers.get(`anthropic-ratelimit-unified-${name}-reset`))
  return mapClaudeUsageWindow(
    {
      utilization: Math.round(fraction * 10_000) / 100,
      resets_at: Number.isFinite(resetSeconds) && resetSeconds > 0 ? resetSeconds : undefined
    },
    windowMinutes
  )
}

/** The reading a response's headers give, or null when it carries no unified windows. */
export function claudeProjectAccountLimitsFromHeaders(
  headers: HeaderReader,
  now: number
): ProviderRateLimits | null {
  const session = unifiedWindow(headers, '5h', SESSION_WINDOW_MINUTES)
  const weekly = unifiedWindow(headers, '7d', WEEKLY_WINDOW_MINUTES)
  if (!session && !weekly) {
    return null
  }
  return {
    provider: 'claude',
    session,
    weekly,
    updatedAt: now,
    error: null,
    status: 'ok',
    usageMetadata: { source: 'oauth' }
  }
}

export function claudeProjectAccountFailure(
  failureKind: UsageRateLimitFailureKind,
  error: string,
  now: number,
  retryAtMs?: number
): ProviderRateLimits {
  return {
    provider: 'claude',
    session: null,
    weekly: null,
    updatedAt: now,
    error,
    status: 'error',
    usageMetadata: retryAtMs ? { failureKind, retryAtMs } : { failureKind }
  }
}

function retryAfterMs(headers: HeaderReader, now: number): number | undefined {
  const seconds = Number(headers.get('retry-after'))
  return Number.isFinite(seconds) && seconds > 0 ? now + seconds * 1000 : undefined
}

/** Never throws, and never puts the token in a reading: errors reach the renderer and the logs. */
export async function probeClaudeProjectAccountUsage(
  token: string,
  options: { signal?: AbortSignal; fetch?: ProbeFetch; now?: () => number } = {}
): Promise<ProviderRateLimits> {
  const now = options.now ?? Date.now
  const fetchImpl: ProbeFetch =
    options.fetch ?? ((url, init) => getMainHttpClient().fetch(url, init))
  let response: Response
  try {
    response = await fetchImpl(PROBE_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'oauth-2025-04-20',
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: PROBE_MODEL,
        max_tokens: 1,
        messages: [{ role: 'user', content: '.' }]
      }),
      signal: abortSignalWithTimeout(options.signal, PROBE_TIMEOUT_MS)
    })
  } catch {
    return claudeProjectAccountFailure('network', 'The usage request did not complete.', now())
  }
  // Headers first: an account at its limit answers 429 and still sends its windows.
  const limits = claudeProjectAccountLimitsFromHeaders(response.headers, now())
  void response.body?.cancel().catch(() => {})
  if (limits) {
    return limits
  }
  const status = response.status
  if (status === 401 || status === 403) {
    return claudeProjectAccountFailure('stale-token', 'The account token was refused.', now())
  }
  if (status === 429) {
    return claudeProjectAccountFailure(
      'rate-limited',
      'The usage request was rate limited.',
      now(),
      retryAfterMs(response.headers, now())
    )
  }
  return claudeProjectAccountFailure(
    status >= 500 ? 'server' : 'unknown',
    `The usage request failed (HTTP ${status}).`,
    now()
  )
}

/** A refused or missing token will not come back on its own, so its old numbers go at once. */
function dropsLastReading(fresh: ProviderRateLimits): boolean {
  const kind = fresh.usageMetadata?.failureKind
  return kind === 'stale-token' || kind === 'missing-credentials'
}

type ClaudeProjectAccountRef = { id: string; label: string }

/** Per-account cache and floors for the probe; tokens are read per probe and never kept here. */
export class ClaudeProjectAccountUsageReader implements ClaudeProjectAccountUsageSource {
  private readonly readings = new Map<string, ProviderRateLimits>()
  private readonly lastReadAt = new Map<string, number>()
  private readonly reading = new Set<string>()
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly options: {
      listAccounts: () => readonly ClaudeProjectAccountRef[]
      readToken: (id: string) => string | null
      probe?: (token: string) => Promise<ProviderRateLimits>
      now?: () => number
    }
  ) {}

  private now(): number {
    return (this.options.now ?? Date.now)()
  }

  private isDue(id: string, force: boolean, now: number): boolean {
    if (this.reading.has(id)) {
      return false
    }
    const last = this.lastReadAt.get(id)
    const elapsed = last === undefined ? Number.POSITIVE_INFINITY : now - last
    const floor = force
      ? CLAUDE_PROJECT_USAGE_FORCED_FLOOR_MS
      : CLAUDE_PROJECT_USAGE_AUTOMATIC_FLOOR_MS
    // A clock moved backwards admits the read instead of waiting for the old timestamp.
    if (elapsed >= 0 && elapsed < floor) {
      return false
    }
    const retryAt = this.readings.get(id)?.usageMetadata?.retryAtMs
    return force || retryAt === undefined || retryAt <= now
  }

  private async read(id: string): Promise<ProviderRateLimits> {
    const token = this.options.readToken(id)
    if (!token) {
      return claudeProjectAccountFailure(
        'missing-credentials',
        'The account has no saved token.',
        this.now()
      )
    }
    try {
      return await (this.options.probe ?? probeClaudeProjectAccountUsage)(token)
    } catch {
      return claudeProjectAccountFailure('unknown', 'The usage request failed.', this.now())
    }
  }

  async refresh({
    force,
    keepLastReading
  }: Parameters<ClaudeProjectAccountUsageSource['refresh']>[0]): Promise<void> {
    const now = this.now()
    const due = this.options.listAccounts().filter((account) => this.isDue(account.id, force, now))
    if (due.length === 0) {
      return
    }
    for (const account of due) {
      this.reading.add(account.id)
      this.lastReadAt.set(account.id, now)
    }
    this.emit()
    await Promise.all(
      due.map(async (account) => {
        const fresh = await this.read(account.id)
        const previous = this.readings.get(account.id) ?? null
        this.readings.set(
          account.id,
          dropsLastReading(fresh) ? fresh : keepLastReading(fresh, previous)
        )
        this.reading.delete(account.id)
        this.emit()
      })
    )
  }

  /** One entry per current account, in the store's order; a removed account's reading goes. */
  snapshot(): ClaudeProjectAccountUsage[] {
    const accounts = this.options.listAccounts()
    const ids = new Set(accounts.map((account) => account.id))
    for (const id of this.readings.keys()) {
      if (!ids.has(id)) {
        this.readings.delete(id)
        this.lastReadAt.delete(id)
      }
    }
    return accounts.map((account) => {
      const rateLimits = this.readings.get(account.id) ?? null
      return {
        accountId: account.id,
        label: account.label,
        rateLimits,
        updatedAt: rateLimits?.updatedAt ?? 0,
        isFetching: this.reading.has(account.id)
      }
    })
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener()
    }
  }
}
