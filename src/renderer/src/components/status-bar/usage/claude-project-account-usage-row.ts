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
