// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store/index'
import type { ClaudeProjectAccountUsage } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../../ui/dropdown-menu'
import { ClaudeProjectAccountUsageRows } from './ClaudeProjectAccountUsageRows'
import {
  claudeProjectAccountReading,
  getClaudeProjectAccountCardStatus,
  getClaudeProjectAccountRowState
} from './claude-project-account-usage-row'

vi.mock('./usage-meter', () => ({
  UsageDisplayToggle: () => null,
  UsageBar: () => null,
  UsageValue: ({ usedPercent }: { usedPercent: number }) => <span>{`${usedPercent}%`}</span>
}))
const HOUR = 3_600_000
const NOW = Date.UTC(2026, 11, 3, 12, 0, 0)

beforeEach(() => {
  // Why only Date: the card's "Updated" line and the resets read the clock; menus need real timers.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  useAppStore.setState({ recordFeatureInteraction: vi.fn(), usagePercentageDisplay: 'used' })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function account(overrides: Partial<ClaudeProjectAccountUsage> = {}): ClaudeProjectAccountUsage {
  const now = NOW
  return {
    accountId: 'acme',
    label: 'ACME',
    updatedAt: now,
    isFetching: false,
    rateLimits: {
      provider: 'claude',
      session: {
        usedPercent: 42,
        windowMinutes: 300,
        resetsAt: now + 2 * HOUR,
        resetDescription: null
      },
      weekly: {
        usedPercent: 8,
        windowMinutes: 10_080,
        resetsAt: now + 72 * HOUR,
        resetDescription: null
      },
      updatedAt: now,
      error: null,
      status: 'ok'
    },
    ...overrides
  }
}

function renderRows(
  accounts: ClaudeProjectAccountUsage[],
  mode: 'verbose' | 'compact',
  { actionsAvailable = true, onOpenAccounts = () => {} } = {}
) {
  return render(
    <DropdownMenu open>
      <DropdownMenuTrigger>Usage</DropdownMenuTrigger>
      <DropdownMenuContent>
        <ClaudeProjectAccountUsageRows
          accounts={accounts}
          display="used"
          mode={mode}
          actionsAvailable={actionsAvailable}
          onOpenAccounts={onOpenAccounts}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Opens the row's details panel the way a click does, and returns it. */
async function openDetails(): Promise<HTMLElement> {
  const trigger = document.querySelector<HTMLElement>('[data-slot="dropdown-menu-sub-trigger"]')
  expect(trigger).not.toBeNull()
  fireEvent.click(trigger!)
  await screen.findByText(/Updated|Not yet updated/)
  return document.querySelector<HTMLElement>('[data-slot="dropdown-menu-sub-content"]')!
}

const refused = (
  failureKind: 'stale-token' | 'network'
): ClaudeProjectAccountUsage['rateLimits'] => ({
  provider: 'claude',
  session: null,
  weekly: null,
  updatedAt: 1,
  error: 'refused',
  status: 'error',
  usageMetadata: { failureKind }
})

describe('claudeProjectAccountReading', () => {
  it('stands in a loading Claude reading until the first read ends', () => {
    expect(
      claudeProjectAccountReading(account({ rateLimits: null, isFetching: true }))
    ).toMatchObject({
      provider: 'claude',
      status: 'fetching',
      session: null,
      weekly: null
    })
    expect(claudeProjectAccountReading(account({ rateLimits: null })).status).toBe('idle')
  })
})

describe('getClaudeProjectAccountRowState', () => {
  const failed = (failureKind: 'missing-credentials' | 'stale-token' | 'network') =>
    getClaudeProjectAccountRowState(
      {
        provider: 'claude',
        session: null,
        weekly: null,
        updatedAt: 1,
        error: 'failed',
        status: 'error',
        usageMetadata: { failureKind }
      },
      false
    )

  it('names a missing or refused token and points to where it is replaced', () => {
    expect(failed('missing-credentials')).toMatchObject({
      kind: 'error',
      statusLabel: 'No saved token',
      detail: 'Add the token again in Settings > Accounts.'
    })
    expect(failed('stale-token')).toMatchObject({ kind: 'error', statusLabel: 'Token refused' })
  })

  it('uses the usual row states for everything else', () => {
    expect(failed('network')).toMatchObject({ kind: 'error', statusLabel: 'Network issue' })
    expect(
      getClaudeProjectAccountRowState(
        claudeProjectAccountReading(account({ rateLimits: null })),
        false
      ).kind
    ).toBe('loading')
  })
})

describe('getClaudeProjectAccountCardStatus', () => {
  const cardStatus = (rateLimits: ClaudeProjectAccountUsage['rateLimits'], isFetching = false) =>
    getClaudeProjectAccountCardStatus(
      getClaudeProjectAccountRowState(
        claudeProjectAccountReading(account({ rateLimits, isFetching })),
        false
      )
    )

  it('says the first read is under way until it ends', () => {
    expect(cardStatus(null, true)).toEqual({
      tone: 'loading',
      label: 'Loading usage…',
      detail: null
    })
  })

  it('keeps the token wording, which Orca would phrase as a Claude login', () => {
    expect(cardStatus(refused('stale-token'))).toEqual({
      tone: 'error',
      label: 'Token refused',
      detail: 'Add the token again in Settings > Accounts.'
    })
  })

  it('leaves windows and other failures to the usual panel', () => {
    expect(cardStatus(refused('network'))).toBeNull()
    expect(
      getClaudeProjectAccountCardStatus(
        getClaudeProjectAccountRowState(claudeProjectAccountReading(account()), true)
      )
    ).toBeNull()
  })
})

describe('ClaudeProjectAccountUsageRows details panel', () => {
  it('drills into the account card the default Claude row uses, with what the probe read', async () => {
    renderRows([account()], 'verbose')
    const panel = await openDetails()
    expect(within(panel).getByText('Claude')).toBeTruthy()
    expect(within(panel).getByText('Updated just now')).toBeTruthy()
    expect(within(panel).getByText('ACME')).toBeTruthy()
    expect(panel.querySelector('[data-usage-window="5h"]')?.textContent).toContain('42%')
    expect(panel.querySelector('[data-usage-window="Weekly"]')?.textContent).toContain('8%')
  })

  it('leaves out what the probe cannot read instead of showing zero', async () => {
    renderRows([account()], 'verbose')
    const panel = await openDetails()
    expect(panel.querySelectorAll('[data-usage-window]')).toHaveLength(2)
    expect(panel.querySelector('[data-usage-window="Fable"]')).toBeNull()
    expect(within(panel).queryByText(/credits/i)).toBeNull()
  })

  it('dates the card from the last read', async () => {
    const readAt = NOW - 3 * 60_000
    const base = account()
    renderRows(
      [{ ...base, updatedAt: readAt, rateLimits: { ...base.rateLimits!, updatedAt: readAt } }],
      'verbose'
    )
    const panel = await openDetails()
    expect(within(panel).getByText('Updated 3m ago')).toBeTruthy()
  })

  it('ends in the per-project accounts settings instead of adding a login', async () => {
    const onOpenAccounts = vi.fn()
    renderRows([account()], 'verbose', { onOpenAccounts })
    const panel = await openDetails()
    expect(within(panel).queryByText(/Add another account/)).toBeNull()
    fireEvent.click(within(panel).getByRole('menuitem', { name: /Manage accounts per project/ }))
    expect(onOpenAccounts).toHaveBeenCalledTimes(1)
  })

  it('says a refused token in the card and where to replace it', async () => {
    renderRows([account({ rateLimits: refused('stale-token') })], 'verbose')
    const panel = await openDetails()
    const status = within(panel).getByRole('status')
    expect(status.textContent).toContain('Token refused')
    expect(status.textContent).toContain('Add the token again in Settings > Accounts.')
    expect(within(panel).queryByText(/next time Claude runs/)).toBeNull()
  })

  it('keeps a plain, disabled row when the owner cannot act on accounts', () => {
    renderRows([account()], 'verbose', { actionsAvailable: false })
    expect(document.querySelector('[data-slot="dropdown-menu-sub-trigger"]')).toBeNull()
    expect(
      document.querySelector('[data-usage-claude-project-account]')?.closest('[data-disabled]')
    ).not.toBeNull()
  })
})

describe('ClaudeProjectAccountUsageRows', () => {
  it('shows the account as its own Claude row with both windows in Detailed mode', () => {
    renderRows([account()], 'verbose')
    expect(screen.getByText('ACME', { exact: false })).toBeTruthy()
    expect(screen.getByText('42%')).toBeTruthy()
    expect(screen.getByText('8%')).toBeTruthy()
  })

  it('shows the headline window and its reset in Compact mode', () => {
    renderRows([account()], 'compact')
    expect(screen.getByText('42%')).toBeTruthy()
    // The menu renders in a portal, outside the render container.
    expect(document.querySelector('[data-usage-reset]')?.textContent).toBeTruthy()
  })

  it('shows the error in place of the numbers', () => {
    renderRows(
      [
        account({
          rateLimits: {
            provider: 'claude',
            session: null,
            weekly: null,
            updatedAt: 1,
            error: 'refused',
            status: 'error',
            usageMetadata: { failureKind: 'stale-token' }
          }
        })
      ],
      'verbose'
    )
    expect(screen.getByText('Token refused')).toBeTruthy()
  })

  it('renders nothing without accounts', () => {
    renderRows([], 'verbose')
    expect(document.querySelector('[data-usage-claude-project-account]')).toBeNull()
  })
})
