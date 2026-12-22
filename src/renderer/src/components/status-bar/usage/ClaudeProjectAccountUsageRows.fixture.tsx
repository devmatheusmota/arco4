import { UserPlus } from 'lucide-react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type {
  ClaudeProjectAccountUsage,
  ProviderRateLimits,
  RateLimitWindow
} from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { ClaudeProjectAccountUsageRows } from './ClaudeProjectAccountUsageRows'
import { ProviderDetailsMenu } from './ProviderDetailsMenu'
import { UsageRosterPanel } from './UsageRosterPanel'

const NOW = Date.now()
const MIN = 60_000
const HOUR = 60 * MIN
const noop = (): void => {}

function win(usedPercent: number, windowMinutes: number, resetsInMs: number): RateLimitWindow {
  return { usedPercent, windowMinutes, resetsAt: NOW + resetsInMs, resetDescription: null }
}

// The default login: an OAuth reading, with Fable and usage credits.
const PRO: ProviderRateLimits = {
  provider: 'claude',
  planType: 'pro',
  session: win(42, 300, 2 * HOUR + 6 * MIN),
  weekly: win(77, 10_080, 46 * MIN),
  fableWeekly: win(0, 10_080, 46 * MIN),
  updatedAt: NOW - 3 * MIN,
  error: null,
  status: 'ok'
}

// A per-project account read through the probe: the 5-hour and 7-day windows only.
function acme(rateLimits: ProviderRateLimits | null): ClaudeProjectAccountUsage {
  return {
    accountId: 'acme',
    label: 'ACME',
    rateLimits,
    updatedAt: rateLimits?.updatedAt ?? 0,
    isFetching: false
  }
}
const ACME_READING: ProviderRateLimits = {
  provider: 'claude',
  session: win(44, 300, 2 * HOUR + 10 * MIN),
  weekly: win(27, 10_080, 5 * 24 * HOUR + 16 * HOUR),
  updatedAt: NOW - 3 * MIN,
  error: null,
  status: 'ok',
  usageMetadata: { source: 'oauth' }
}
const ACME_REFUSED: ProviderRateLimits = {
  provider: 'claude',
  session: null,
  weekly: null,
  updatedAt: NOW - 3 * MIN,
  error: 'The account token was refused.',
  status: 'error',
  usageMetadata: { failureKind: 'stale-token' }
}

function Roster({ account }: { account: ClaudeProjectAccountUsage }): React.JSX.Element {
  return (
    <div className="flex h-[440px] flex-col bg-background p-3">
      <DropdownMenu defaultOpen modal={false}>
        <DropdownMenuTrigger>Usage</DropdownMenuTrigger>
        <DropdownMenuContent align="start" variant="picker" className="w-[440px]">
          <UsageRosterPanel
            providers={[PRO]}
            display="used"
            statusBarUsageMode="verbose"
            onStatusBarUsageModeChange={noop}
            isRefreshing={false}
            onRefresh={noop}
            onOpenProvider={noop}
            onSignIn={noop}
            canSignIn={() => false}
            onManageAccounts={noop}
            onUsageDetails={noop}
            renderRow={(p, row) => (
              <ProviderDetailsMenu
                provider={p}
                asSubmenu
                variant="account"
                accountLabel="System default"
                triggerContent={row}
                ariaLabel="Open usage details"
              >
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={noop}>
                  <UserPlus className="size-3.5" />
                  Add another account…
                </DropdownMenuItem>
              </ProviderDetailsMenu>
            )}
            renderAfterRow={(p) =>
              p.provider === 'claude' ? (
                <ClaudeProjectAccountUsageRows
                  accounts={[account]}
                  display="used"
                  mode="verbose"
                  actionsAvailable
                  onOpenAccounts={noop}
                />
              ) : null
            }
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** Opens one row's details panel the way a click does. */
function openRow(selector: string): (frame: HTMLElement) => Promise<void> {
  return async (frame) => {
    frame.ownerDocument
      .querySelector<HTMLElement>(selector)
      ?.closest<HTMLElement>('[data-slot="dropdown-menu-sub-trigger"]')
      ?.click()
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
}

const fixture = (account: ClaudeProjectAccountUsage, selector: string) =>
  defineFixture({
    width: 960,
    store: { usagePercentageDisplay: 'used', statusBarUsageMode: 'verbose' },
    render: () => <Roster account={account} />,
    interact: openRow(selector)
  })

export const acmeDetails = fixture(acme(ACME_READING), '[data-usage-claude-project-account]')
export const acmeTokenRefused = fixture(acme(ACME_REFUSED), '[data-usage-claude-project-account]')
export const proDetails = fixture(acme(ACME_READING), '[data-usage-mode]')
