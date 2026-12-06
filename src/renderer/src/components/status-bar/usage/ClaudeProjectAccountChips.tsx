import React from 'react'
import type {
  ClaudeProjectAccountUsage,
  ProviderRateLimits
} from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { claudeProjectAccountReading } from './claude-project-account-usage-row'

/** Arco: each per-project Claude account beside the Claude chip, after its name, so both
 *  subscriptions read at a glance. The measuring row wraps the same way, so the bar collapses
 *  Claude with its accounts as one chip. */
export function WithClaudeProjectAccounts({
  accounts,
  children,
  renderReading
}: {
  accounts: readonly ClaudeProjectAccountUsage[]
  /** The Claude chip itself. */
  children: React.ReactNode
  renderReading: (reading: ProviderRateLimits) => React.ReactNode
}): React.JSX.Element {
  if (accounts.length === 0) {
    return <>{children}</>
  }
  return (
    <span className="inline-flex items-center gap-3">
      {children}
      {accounts.map((account) => (
        <span key={account.accountId} className="inline-flex items-center gap-1">
          <span className="text-muted-foreground">{account.label}</span>
          {renderReading(claudeProjectAccountReading(account))}
        </span>
      ))}
    </span>
  )
}
