import React from 'react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { ClaudeProjectAccountUsage } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { UsagePercentageDisplay } from '../../../../../shared/agent-usage/display/usage-percentage-display'
import type { StatusBarUsageMode } from '../../../../../shared/status-bar/status-bar-usage-mode'
import { getUsageWindowSections } from '../../../../../shared/agent-usage/display/usage-provider-windows'
import { useResetCountdownClock } from './useResetCountdownClock'
import { UsageRow } from './UsageRosterPanel'
import {
  claudeProjectAccountReading,
  getClaudeProjectAccountRowState
} from './claude-project-account-usage-row'

/** Arco: one Claude row per per-project account, under the Claude row and in its format. */
export function ClaudeProjectAccountUsageRows({
  accounts,
  display,
  mode,
  actionsAvailable,
  onOpenAccounts
}: {
  accounts: readonly ClaudeProjectAccountUsage[]
  display: UsagePercentageDisplay
  mode: StatusBarUsageMode
  actionsAvailable: boolean
  onOpenAccounts: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const rows = accounts.map((account) => {
    const reading = claudeProjectAccountReading(account)
    return { account, reading, sections: getUsageWindowSections(reading) }
  })
  const now = useResetCountdownClock(
    rows.flatMap(({ sections }) =>
      sections.flatMap((section) => (section.window ? [section.window.resetsAt] : []))
    )
  )
  if (rows.length === 0) {
    return null
  }
  return (
    <>
      {rows.map(({ account, reading, sections }) => (
        <DropdownMenuItem
          key={account.accountId}
          data-usage-claude-project-account={account.accountId}
          disabled={!actionsAvailable}
          onSelect={onOpenAccounts}
          className="w-full cursor-pointer rounded-none px-3.5 py-2.5"
        >
          <UsageRow
            p={reading}
            display={display}
            state={getClaudeProjectAccountRowState(
              reading,
              sections.some((section) => Boolean(section.window)),
              t
            )}
            showSignInAction={false}
            now={now}
            mode={mode}
            accountLabel={account.label}
          />
        </DropdownMenuItem>
      ))}
    </>
  )
}
