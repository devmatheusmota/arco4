import { useAppStore } from '@/store'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'

/** Arco: the Settings > Accounts anchor of the per-project Claude accounts section. */
export const CLAUDE_PROJECT_ACCOUNTS_SECTION_ID = 'accounts-claude-projects'

// Why local: the account store lives on this computer only; no remote host lists these accounts.
const LOCAL_SCOPE: RuntimeClientTarget = { kind: 'local' }

/** Opens Settings on the per-project Claude accounts section. */
export function useOpenClaudeProjectAccountsSettings(): () => void {
  const openSettingsTarget = useAppStore((s) => s.openSettingsTarget)
  const openSettingsPage = useAppStore((s) => s.openSettingsPage)
  return () => {
    openSettingsTarget({
      pane: 'accounts',
      repoId: null,
      sectionId: CLAUDE_PROJECT_ACCOUNTS_SECTION_ID,
      hostScope: LOCAL_SCOPE
    })
    openSettingsPage()
  }
}
