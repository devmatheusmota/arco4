// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeProjectAccountUsage } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../../ui/dropdown-menu'
import { ClaudeProjectAccountUsageRows } from './ClaudeProjectAccountUsageRows'
import {
  claudeProjectAccountReading,
  getClaudeProjectAccountRowState
} from './claude-project-account-usage-row'

vi.mock('./usage-meter', () => ({
  UsageDisplayToggle: () => null,
  UsageBar: () => null,
  UsageValue: ({ usedPercent }: { usedPercent: number }) => <span>{`${usedPercent}%`}</span>
}))
afterEach(cleanup)

const HOUR = 3_600_000

function account(overrides: Partial<ClaudeProjectAccountUsage> = {}): ClaudeProjectAccountUsage {
  const now = Date.now()
  return {
    accountId: 'emr',
    label: 'EMR',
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

function renderRows(accounts: ClaudeProjectAccountUsage[], mode: 'verbose' | 'compact') {
  return render(
    <DropdownMenu open>
      <DropdownMenuTrigger>Usage</DropdownMenuTrigger>
      <DropdownMenuContent>
        <ClaudeProjectAccountUsageRows
          accounts={accounts}
          display="used"
          mode={mode}
          actionsAvailable
          onOpenAccounts={() => {}}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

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

describe('ClaudeProjectAccountUsageRows', () => {
  it('shows the account as its own Claude row with both windows in Detailed mode', () => {
    renderRows([account()], 'verbose')
    expect(screen.getByText('EMR', { exact: false })).toBeTruthy()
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
