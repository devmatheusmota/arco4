import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useClaudeProjectAccounts } from '@/lib/claude-project-accounts/use-claude-project-accounts'
import { CLAUDE_PROJECT_ACCOUNTS_SECTION_ID } from '@/lib/claude-project-accounts/open-claude-project-accounts-settings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { SettingsRow } from '@/components/settings/form-controls/SettingsFormControls'

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// Module-level so the React Compiler can still compile the component (no try/finally inside it).
async function runWhileBusy(
  setBusy: (busy: boolean) => void,
  action: () => Promise<void>
): Promise<void> {
  setBusy(true)
  try {
    await action()
  } catch (error) {
    toast.error(errorText(error))
  } finally {
    setBusy(false)
  }
}

/** Extra Claude subscriptions a project can pick in its sidebar menu; this computer's only. */
export function ClaudeProjectAccountsSection({
  remote
}: {
  remote: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const state = useClaudeProjectAccounts()
  const searchQuery = useAppStoreKey('settingsSearchQuery')
  const [label, setLabel] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const bridge = window.api.claudeProjectAccounts
  if (!bridge || remote || (searchQuery && !/claude|token|account/i.test(searchQuery))) {
    return null
  }

  const addAccount = (): Promise<void> =>
    runWhileBusy(setBusy, async () => {
      await bridge.addAccount(label.trim(), token.trim())
      setLabel('')
      setToken('')
    })

  const removeAccount = (id: string): Promise<void> =>
    runWhileBusy(setBusy, async () => {
      await bridge.removeAccount(id)
      setConfirmRemoveId(null)
    })

  const projectCount = (id: string): number =>
    Object.values(state?.bindings ?? {}).filter((accountId) => accountId === id).length

  const group = (
    <SettingsGroup
      title={t('claudeProjectAccounts.settings.title', 'Claude accounts per project')}
      description={t(
        'claudeProjectAccounts.settings.description',
        "A project's terminals start with its account's token in CLAUDE_CODE_OAUTH_TOKEN; settings, skills and hooks in ~/.claude stay shared. Choose the account in the project's menu in the sidebar. Projects without one use the default login."
      )}
    >
      {(state?.accounts ?? []).map((account) =>
        confirmRemoveId === account.id ? (
          <SettingsRow
            key={account.id}
            label={t('claudeProjectAccounts.settings.removeConfirm', 'Remove {{name}}?', {
              name: account.label
            })}
            description={t(
              'claudeProjectAccounts.settings.removeConfirmDetail',
              'Its saved token is deleted, and new terminals in its projects use the default login.'
            )}
            control={
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={busy}
                  onClick={() => setConfirmRemoveId(null)}
                >
                  {t('claudeProjectAccounts.settings.cancel', 'Cancel')}
                </Button>
                <Button
                  variant="ghost-destructive"
                  size="xs"
                  disabled={busy}
                  onClick={() => void removeAccount(account.id)}
                >
                  {t('claudeProjectAccounts.settings.remove', 'Remove')}
                </Button>
              </div>
            }
          />
        ) : (
          <SettingsRow
            key={account.id}
            label={account.label}
            description={t(
              'claudeProjectAccounts.settings.projectCount',
              'Projects using it: {{count}}',
              { count: projectCount(account.id) }
            )}
            control={
              <Button
                variant="ghost-destructive"
                size="xs"
                disabled={busy}
                onClick={() => setConfirmRemoveId(account.id)}
              >
                {t('claudeProjectAccounts.settings.remove', 'Remove')}
              </Button>
            }
          />
        )
      )}
      <div data-settings-row="" className="space-y-2 py-3">
        <Label htmlFor="claude-project-account-token">
          {t('claudeProjectAccounts.settings.addTitle', 'Add account')}
        </Label>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label={t('claudeProjectAccounts.settings.nameLabel', 'Account name')}
            value={label}
            disabled={busy}
            onChange={(event) => setLabel(event.target.value)}
            placeholder={t('claudeProjectAccounts.settings.namePlaceholder', 'Name, e.g. Work')}
            spellCheck={false}
            className="w-40"
          />
          <Input
            id="claude-project-account-token"
            type="password"
            value={token}
            disabled={busy}
            onChange={(event) => setToken(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && label.trim() && token.trim()) {
                void addAccount()
              }
            }}
            placeholder={t('claudeProjectAccounts.settings.tokenPlaceholder', 'OAuth token')}
            spellCheck={false}
            autoComplete="off"
            className="min-w-48 flex-1"
          />
          <Button
            size="xs"
            disabled={busy || !label.trim() || !token.trim()}
            onClick={() => void addAccount()}
          >
            {t('claudeProjectAccounts.settings.add', 'Add')}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            'claudeProjectAccounts.settings.tokenHelp',
            "Run claude setup-token signed in to the other subscription and paste the token it prints. It stays in this computer's Arco 4 data folder."
          )}
        </p>
      </div>
    </SettingsGroup>
  )
  // Why the wrapper: the usage panel's link scrolls here, title included, like the Claude section.
  return (
    <div id={CLAUDE_PROJECT_ACCOUNTS_SECTION_ID} className="scroll-mt-6">
      {group}
    </div>
  )
}
