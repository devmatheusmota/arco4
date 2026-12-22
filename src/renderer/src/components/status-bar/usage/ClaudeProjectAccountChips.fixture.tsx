import { defineFixture } from '../../../component-fixtures/component-fixture'
import type {
  ClaudeProjectAccountUsage,
  ProviderRateLimits,
  RateLimitWindow
} from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { StatusBarUsageMode } from '../../../../../shared/status-bar/status-bar-usage-mode'
import { ProviderSegment } from './StatusBarProviderSegment'
import { UsageUnitLabel } from './usage-unit-label'
import { WithClaudeProjectAccounts } from './ClaudeProjectAccountChips'

const NOW = Date.now()
const HOUR = 60 * 60_000

const win = (usedPercent: number, minutes: number, resetsInMs: number): RateLimitWindow => ({
  usedPercent,
  windowMinutes: minutes,
  resetsAt: NOW + resetsInMs,
  resetDescription: null
})

const reading = (session: number, weekly: number): ProviderRateLimits => ({
  provider: 'claude',
  session: win(session, 300, 2 * HOUR),
  weekly: win(weekly, 10_080, 61 * HOUR),
  updatedAt: NOW - 30_000,
  error: null,
  status: 'ok'
})

const pro = reading(40, 22)
const acme: ClaudeProjectAccountUsage = {
  accountId: 'acme',
  label: 'ACME',
  rateLimits: reading(71, 48),
  updatedAt: NOW,
  isFetching: false
}

function bar(mode: StatusBarUsageMode) {
  return defineFixture({
    width: 520,
    render: () => (
      <div className="flex items-center gap-3 whitespace-nowrap border-t border-border bg-background px-2 py-1 text-[11px]">
        {mode === 'compact' ? <UsageUnitLabel display="used" /> : null}
        <WithClaudeProjectAccounts
          accounts={[acme]}
          renderReading={(p) => <ProviderSegment p={p} display="used" mode={mode} barMode={mode} />}
        >
          <ProviderSegment p={pro} display="used" mode={mode} barMode={mode} />
        </WithClaudeProjectAccounts>
      </div>
    )
  })
}

export const compactBar = bar('compact')
export const detailedBar = bar('verbose')
