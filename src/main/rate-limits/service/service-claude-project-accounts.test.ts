import { expect, it, vi } from 'vitest'
import type {
  ClaudeProjectAccountUsage,
  ProviderRateLimits,
  RateLimitState
} from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import { RateLimitService } from './rate-limit-service'
import type { ClaudeProjectAccountUsageSource } from './service-types'

vi.mock('../../minimax/minimax-cookie-store', () => ({
  hasMiniMaxSessionCookie: async () => false
}))
vi.mock('../../minimax/minimax-api-key-store', () => ({ hasMiniMaxApiKey: async () => false }))
vi.mock('../../zcode/zcode-plan-api-key-store', () => ({ hasZcodePlanApiKey: async () => false }))

const entry: ClaudeProjectAccountUsage = {
  accountId: 'acme',
  label: 'ACME',
  rateLimits: null,
  updatedAt: 0,
  isFetching: false
}

function fakeSource() {
  let notify: () => void = () => {}
  const refresh = vi.fn<ClaudeProjectAccountUsageSource['refresh']>(async () => {})
  const source: ClaudeProjectAccountUsageSource = {
    refresh,
    snapshot: () => [entry],
    onChange: (listener) => {
      notify = listener
      return () => {}
    }
  }
  return { source, refresh, notify: () => notify() }
}

it('publishes per-project Claude accounts with every state', async () => {
  const service = new RateLimitService()
  const { source, notify } = fakeSource()
  service.setClaudeProjectAccountUsageSource(source)
  expect((await service.getState()).claudeProjectAccounts).toEqual([entry])

  const published: RateLimitState[] = []
  service.onStateChange((state) => published.push(state.rateLimits))
  notify()
  await vi.waitFor(() => expect(published.at(-1)?.claudeProjectAccounts).toEqual([entry]))
})

it('reads the accounts only while someone watches and Claude usage is on', () => {
  const service = new RateLimitService()
  const { source, refresh } = fakeSource()
  service.setClaudeProjectAccountUsageSource(source)
  expect(refresh).not.toHaveBeenCalled()

  service.addUsageViewer()
  service.claudeProjectAccountsChanged()
  expect(refresh).toHaveBeenCalledWith(expect.objectContaining({ force: false }))

  refresh.mockClear()
  service.setClaudeOAuthUsageEnabledResolver(() => false)
  service.claudeProjectAccountsChanged()
  expect(refresh).not.toHaveBeenCalled()
})

it('hands the service stale policy to the reader: a transient failure keeps recent numbers', () => {
  const service = new RateLimitService()
  const { source, refresh } = fakeSource()
  service.setClaudeProjectAccountUsageSource(source)
  service.addUsageViewer()
  service.claudeProjectAccountsChanged()
  const keepLastReading = refresh.mock.calls[0]?.[0].keepLastReading
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.UTC(2026, 5, 1, 12))
  const now = Date.now()
  const previous: ProviderRateLimits = {
    provider: 'claude',
    session: {
      usedPercent: 37,
      windowMinutes: 300,
      resetsAt: now + 3_600_000,
      resetDescription: null
    },
    weekly: null,
    updatedAt: now,
    error: null,
    status: 'ok'
  }
  const failed: ProviderRateLimits = {
    provider: 'claude',
    session: null,
    weekly: null,
    updatedAt: now,
    error: 'offline',
    status: 'error',
    usageMetadata: { failureKind: 'network' }
  }
  expect(keepLastReading?.(failed, previous)).toMatchObject({
    status: 'error',
    session: { usedPercent: 37 }
  })
  vi.useRealTimers()
})
