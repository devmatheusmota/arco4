import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type {
  ClaudeProjectAccountUsage,
  ProviderRateLimits
} from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { getUsageRosterRowState, type UsageRosterRowState } from './usage-roster-row-state'

/** The row's reading: main's, or a loading placeholder until the account's first read ends. */
export function claudeProjectAccountReading(
  account: ClaudeProjectAccountUsage
): ProviderRateLimits {
  if (account.rateLimits) {
    return account.rateLimits
  }
  return {
    provider: 'claude',
    session: null,
    weekly: null,
    updatedAt: 0,
    error: null,
    status: account.isFetching ? 'fetching' : 'idle'
  }
}

/** Orca's row states, except a missing or refused token, which only a new token fixes. */
export function getClaudeProjectAccountRowState(
  reading: ProviderRateLimits,
  hasUsage: boolean,
  t: Translate = translate
): UsageRosterRowState {
  const failureKind = reading.usageMetadata?.failureKind
  if (!hasUsage && reading.status === 'error') {
    const detail = t(
      'claudeProjectAccounts.usage.tokenHelp',
      'Add the token again in Settings > Accounts.'
    )
    if (failureKind === 'missing-credentials') {
      return {
        kind: 'error',
        statusLabel: t('claudeProjectAccounts.usage.noToken', 'No saved token'),
        detail
      }
    }
    if (failureKind === 'stale-token') {
      return {
        kind: 'error',
        statusLabel: t('claudeProjectAccounts.usage.tokenRefused', 'Token refused'),
        detail
      }
    }
  }
  return getUsageRosterRowState(reading, hasUsage, t)
}

export type ClaudeProjectAccountCardStatus = {
  tone: 'loading' | 'error'
  label: string
  detail: string | null
}

/**
 * What the details card says in place of its windows, or null to let the windows (and Orca's own
 * error copy) show. Orca's copy for a missing or refused token speaks of a Claude login that runs
 * again, which a setup-token never does, so those two keep the row's wording.
 */
export function getClaudeProjectAccountCardStatus(
  state: UsageRosterRowState
): ClaudeProjectAccountCardStatus | null {
  if (state.kind === 'loading' && state.statusLabel) {
    return { tone: 'loading', label: state.statusLabel, detail: null }
  }
  if (state.kind === 'error' && state.statusLabel && state.detail) {
    return { tone: 'error', label: state.statusLabel, detail: state.detail }
  }
  return null
}
