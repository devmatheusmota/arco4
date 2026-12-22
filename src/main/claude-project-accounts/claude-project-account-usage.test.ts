import { describe, expect, it, vi } from 'vitest'
import type { ProviderRateLimits } from '../../shared/agent-usage/rate-limits/rate-limit-types'
import {
  CLAUDE_PROJECT_USAGE_AUTOMATIC_FLOOR_MS,
  CLAUDE_PROJECT_USAGE_FORCED_FLOOR_MS,
  ClaudeProjectAccountUsageReader,
  claudeProjectAccountFailure,
  claudeProjectAccountLimitsFromHeaders,
  probeClaudeProjectAccountUsage
} from './claude-project-account-usage'

const TOKEN = `sk-ant-oat01-${'e'.repeat(48)}`
const NOW = Date.UTC(2026, 11, 3, 12, 0, 0)
const FIVE_HOUR_RESET_S = NOW / 1000 + 2 * 3600
const WEEKLY_RESET_S = NOW / 1000 + 3 * 86_400

function unifiedHeaders(extra: Record<string, string> = {}): Headers {
  return new Headers({
    'anthropic-ratelimit-unified-5h-utilization': '0.4237',
    'anthropic-ratelimit-unified-5h-reset': String(FIVE_HOUR_RESET_S),
    'anthropic-ratelimit-unified-7d-utilization': '0.08',
    'anthropic-ratelimit-unified-7d-reset': String(WEEKLY_RESET_S),
    ...extra
  })
}

function respond(status: number, headers: Headers = new Headers()): Response {
  return new Response('{}', { status, headers })
}

describe('claudeProjectAccountLimitsFromHeaders', () => {
  it('maps the 5-hour and 7-day windows to percentages with reset times in ms', () => {
    const reading = claudeProjectAccountLimitsFromHeaders(unifiedHeaders(), NOW)
    expect(reading).toMatchObject({
      provider: 'claude',
      status: 'ok',
      error: null,
      updatedAt: NOW,
      session: { usedPercent: 42.37, windowMinutes: 300, resetsAt: FIVE_HOUR_RESET_S * 1000 },
      weekly: { usedPercent: 8, windowMinutes: 10_080, resetsAt: WEEKLY_RESET_S * 1000 }
    })
  })

  it('keeps one window when the other is missing, and clamps a spent window to 100', () => {
    const reading = claudeProjectAccountLimitsFromHeaders(
      new Headers({ 'anthropic-ratelimit-unified-7d-utilization': '1.3' }),
      NOW
    )
    expect(reading?.session).toBeNull()
    expect(reading?.weekly).toMatchObject({ usedPercent: 100, resetsAt: null })
  })

  it('returns null without unified windows', () => {
    expect(claudeProjectAccountLimitsFromHeaders(new Headers(), NOW)).toBeNull()
    expect(
      claudeProjectAccountLimitsFromHeaders(
        new Headers({ 'anthropic-ratelimit-unified-5h-utilization': 'n/a' }),
        NOW
      )
    ).toBeNull()
  })
})

describe('probeClaudeProjectAccountUsage', () => {
  const probe = (fetch: (url: string, init: RequestInit) => Promise<Response>) =>
    probeClaudeProjectAccountUsage(TOKEN, { fetch, now: () => NOW })

  it('sends one single-token request with the account token', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    await probe(async (url, init) => {
      calls.push({ url, init })
      return respond(200, unifiedHeaders())
    })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('https://api.anthropic.com/v1/messages')
    expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe(`Bearer ${TOKEN}`)
    expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({ max_tokens: 1 })
  })

  it('reads the windows off a 429 at the limit', async () => {
    const reading = await probe(async () =>
      respond(429, unifiedHeaders({ 'anthropic-ratelimit-unified-status': 'rejected' }))
    )
    expect(reading.status).toBe('ok')
    expect(reading.session?.usedPercent).toBe(42.37)
  })

  it('turns failures into error readings that never carry the token', async () => {
    const refused = await probe(async () => respond(401))
    const limited = await probe(async () => respond(429, new Headers({ 'retry-after': '120' })))
    const server = await probe(async () => respond(503))
    const offline = await probe(async () => {
      throw new Error(`connect failed for ${TOKEN}`)
    })
    expect(refused.usageMetadata?.failureKind).toBe('stale-token')
    expect(limited.usageMetadata).toMatchObject({
      failureKind: 'rate-limited',
      retryAtMs: NOW + 120_000
    })
    expect(server.usageMetadata?.failureKind).toBe('server')
    expect(offline.usageMetadata?.failureKind).toBe('network')
    for (const reading of [refused, limited, server, offline]) {
      expect(reading.status).toBe('error')
      expect(JSON.stringify(reading)).not.toContain(TOKEN)
    }
  })
})

function okReading(usedPercent: number, at: number): ProviderRateLimits {
  return {
    provider: 'claude',
    session: { usedPercent, windowMinutes: 300, resetsAt: at + 3_600_000, resetDescription: null },
    weekly: null,
    updatedAt: at,
    error: null,
    status: 'ok'
  }
}

function setup(options: { token?: string | null } = {}) {
  let now = NOW
  const probe = vi.fn(async () => okReading(10, now))
  const accounts = [{ id: 'acme', label: 'ACME' }]
  const reader = new ClaudeProjectAccountUsageReader({
    listAccounts: () => accounts,
    readToken: () => (options.token === undefined ? TOKEN : options.token),
    probe,
    now: () => now
  })
  const keepLastReading = vi.fn((fresh: ProviderRateLimits) => fresh)
  return {
    reader,
    probe,
    accounts,
    keepLastReading,
    advance: (ms: number) => {
      now += ms
    },
    refresh: (force: boolean) => reader.refresh({ force, keepLastReading })
  }
}

describe('ClaudeProjectAccountUsageReader', () => {
  it('shows each account under its own name, loading until its first read ends', async () => {
    const { reader, refresh } = setup()
    expect(reader.snapshot()).toEqual([
      { accountId: 'acme', label: 'ACME', rateLimits: null, updatedAt: 0, isFetching: false }
    ])
    const pending = refresh(false)
    expect(reader.snapshot()[0]?.isFetching).toBe(true)
    await pending
    expect(reader.snapshot()[0]).toMatchObject({
      isFetching: false,
      updatedAt: NOW,
      rateLimits: { status: 'ok', session: { usedPercent: 10 } }
    })
  })

  it('keeps automatic reads at least the automatic floor apart', async () => {
    const { probe, advance, refresh } = setup()
    await refresh(false)
    advance(CLAUDE_PROJECT_USAGE_AUTOMATIC_FLOOR_MS - 1)
    await refresh(false)
    expect(probe).toHaveBeenCalledTimes(1)
    advance(1)
    await refresh(false)
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('lets a user refresh in sooner, but never under the forced floor', async () => {
    const { probe, advance, refresh } = setup()
    await refresh(true)
    advance(CLAUDE_PROJECT_USAGE_FORCED_FLOOR_MS - 1)
    await refresh(true)
    expect(probe).toHaveBeenCalledTimes(1)
    advance(1)
    await refresh(true)
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('does not start a second read of an account while one is in flight', async () => {
    const { probe, refresh, advance } = setup()
    const first = refresh(true)
    advance(CLAUDE_PROJECT_USAGE_AUTOMATIC_FLOOR_MS)
    await Promise.all([first, refresh(true), refresh(false)])
    expect(probe).toHaveBeenCalledTimes(1)
  })

  it('reports a missing token without a request', async () => {
    const { reader, probe, refresh } = setup({ token: null })
    await refresh(false)
    expect(probe).not.toHaveBeenCalled()
    expect(reader.snapshot()[0]?.rateLimits?.usageMetadata?.failureKind).toBe('missing-credentials')
  })

  it('passes transient failures through the stale policy, and drops numbers on a refused token', async () => {
    const { reader, probe, keepLastReading, advance, refresh } = setup()
    await refresh(false)
    probe.mockResolvedValueOnce(claudeProjectAccountFailure('network', 'offline', NOW))
    advance(CLAUDE_PROJECT_USAGE_AUTOMATIC_FLOOR_MS)
    await refresh(false)
    expect(keepLastReading).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'error' }),
      expect.objectContaining({ status: 'ok' })
    )
    keepLastReading.mockClear()
    probe.mockResolvedValueOnce(claudeProjectAccountFailure('stale-token', 'refused', NOW))
    advance(CLAUDE_PROJECT_USAGE_AUTOMATIC_FLOOR_MS)
    await refresh(false)
    expect(keepLastReading).not.toHaveBeenCalled()
    expect(reader.snapshot()[0]?.rateLimits).toMatchObject({ session: null, status: 'error' })
  })

  it('waits out a Retry-After on automatic reads only', async () => {
    const { probe, advance, refresh } = setup()
    probe.mockResolvedValueOnce(
      claudeProjectAccountFailure('rate-limited', 'limited', NOW, NOW + 3_600_000)
    )
    await refresh(false)
    advance(CLAUDE_PROJECT_USAGE_AUTOMATIC_FLOOR_MS)
    await refresh(false)
    expect(probe).toHaveBeenCalledTimes(1)
    await refresh(true)
    expect(probe).toHaveBeenCalledTimes(2)
  })

  it('forgets a removed account and tells listeners about every change', async () => {
    const { reader, accounts, refresh } = setup()
    const listener = vi.fn()
    reader.onChange(listener)
    await refresh(false)
    expect(listener).toHaveBeenCalledTimes(2)
    accounts.splice(0)
    expect(reader.snapshot()).toEqual([])
  })
})
