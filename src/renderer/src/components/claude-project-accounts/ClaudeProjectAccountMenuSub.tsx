import React from 'react'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useClaudeProjectAccounts } from '@/lib/claude-project-accounts/use-claude-project-accounts'
import { resolveClaudeProjectBinding } from '../../../../shared/claude-project-accounts/claude-project-account-resolution'
import type { Repo } from '../../../../shared/repository/repo-types'

// Account ids never hold a colon.
const DEFAULT_LOGIN = ':default'

/** "Claude account" in a local project's menu; hidden until an extra account is saved. */
export function ClaudeProjectAccountMenuSub({ repo }: { repo: Repo }): React.JSX.Element | null {
  const t = useTranslate()
  const state = useClaudeProjectAccounts()
  if (!state || state.accounts.length === 0 || repo.connectionId) {
    return null
  }
  const current = resolveClaudeProjectBinding(state.bindings, [repo.path])?.accountId ?? null
  const choose = async (value: string): Promise<void> => {
    const accountId = value === DEFAULT_LOGIN ? null : value
    if (accountId === current) {
      return
    }
    try {
      await window.api.claudeProjectAccounts?.setProjectAccount(repo.path, accountId)
      const account = state.accounts.find((entry) => entry.id === accountId)
      toast.success(
        account
          ? t(
              'claudeProjectAccounts.menu.switched',
              'New terminals in {{project}} use the {{account}} Claude account.',
              { project: repo.displayName, account: account.label }
            )
          : t(
              'claudeProjectAccounts.menu.switchedDefault',
              'New terminals in {{project}} use the default Claude login.',
              { project: repo.displayName }
            )
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <KeyRound className="size-3.5" />
        {t('claudeProjectAccounts.menu.title', 'Claude account')}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup
          value={current ?? DEFAULT_LOGIN}
          onValueChange={(value) => void choose(value)}
        >
          <DropdownMenuRadioItem value={DEFAULT_LOGIN} indicator="check">
            {t('claudeProjectAccounts.menu.default', 'Default')}
          </DropdownMenuRadioItem>
          {state.accounts.map((account) => (
            <DropdownMenuRadioItem key={account.id} value={account.id} indicator="check">
              <span className="max-w-48 truncate">{account.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
