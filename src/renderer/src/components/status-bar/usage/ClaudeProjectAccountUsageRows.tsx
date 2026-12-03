import React from 'react'
import { TriangleAlert, UserCog } from 'lucide-react'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { ClaudeProjectAccountUsage } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { UsagePercentageDisplay } from '../../../../../shared/agent-usage/display/usage-percentage-display'
import type { StatusBarUsageMode } from '../../../../../shared/status-bar/status-bar-usage-mode'
import { getUsageWindowSections } from '../../../../../shared/agent-usage/display/usage-provider-windows'
import { useResetCountdownClock } from './useResetCountdownClock'
import { UsageRow } from './UsageRosterPanel'
import { ProviderDetailsMenu } from './ProviderDetailsMenu'
import {
  claudeProjectAccountReading,
  getClaudeProjectAccountCardStatus,
  getClaudeProjectAccountRowState,
  type ClaudeProjectAccountCardStatus
} from './claude-project-account-usage-row'

function CardStatus({ status }: { status: ClaudeProjectAccountCardStatus }): React.JSX.Element {
  return (
    <div role="status" className="space-y-0.5">
      <div className="flex min-w-0 items-center gap-1.5">
        {status.tone === 'error' ? (
          <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-status-warning-text" />
        ) : null}
        <span
          className={cn(
            'truncate text-[13px]',
            status.tone === 'error' ? 'font-medium' : 'text-muted-foreground'
          )}
        >
          {status.label}
        </span>
      </div>
      {status.detail ? <div className="text-muted-foreground">{status.detail}</div> : null}
    </div>
  )
}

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
  /** Opens Settings > Accounts on the per-project accounts section. */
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
      {rows.map(({ account, reading, sections }) => {
        const state = getClaudeProjectAccountRowState(
          reading,
          sections.some((section) => Boolean(section.window)),
          t
        )
        // Why the contents wrapper: it tags the row without adding a box to the trigger's layout.
        const rowNode = (
          <div data-usage-claude-project-account={account.accountId} className="contents">
            <UsageRow
              p={reading}
              display={display}
              state={state}
              showSignInAction={false}
              now={now}
              mode={mode}
              accountLabel={account.label}
            />
          </div>
        )
        if (!actionsAvailable) {
          return (
            <DropdownMenuItem
              key={account.accountId}
              disabled
              className="w-full cursor-pointer rounded-none px-3.5 py-2.5"
            >
              {rowNode}
            </DropdownMenuItem>
          )
        }
        const cardStatus = getClaudeProjectAccountCardStatus(state)
        // Same drill-in as the default Claude row: the account card, then where the account is managed.
        return (
          <ProviderDetailsMenu
            key={account.accountId}
            provider={reading}
            asSubmenu
            variant="account"
            triggerContent={rowNode}
            accountLabel={account.label}
            accountStatus={cardStatus ? <CardStatus status={cardStatus} /> : undefined}
            ariaLabel={t(
              'auto.components.status.bar.UsageRosterPanel.openDetails',
              'Open usage details'
            )}
          >
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onOpenAccounts}>
              <UserCog className="size-3.5" />
              {t('claudeProjectAccounts.usage.manageAccounts', 'Manage accounts per project…')}
            </DropdownMenuItem>
          </ProviderDetailsMenu>
        )
      })}
    </>
  )
}
