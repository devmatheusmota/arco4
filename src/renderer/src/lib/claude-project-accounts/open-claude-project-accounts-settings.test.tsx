// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useAppStore } from '@/store/index'
import {
  CLAUDE_PROJECT_ACCOUNTS_SECTION_ID,
  useOpenClaudeProjectAccountsSettings
} from './open-claude-project-accounts-settings'

it("opens this computer's Settings on the per-project accounts section", () => {
  const openSettingsTarget = vi.fn()
  const openSettingsPage = vi.fn()
  useAppStore.setState({ openSettingsTarget, openSettingsPage })
  const { result } = renderHook(() => useOpenClaudeProjectAccountsSettings())
  result.current()
  expect(openSettingsTarget).toHaveBeenCalledWith({
    pane: 'accounts',
    repoId: null,
    sectionId: CLAUDE_PROJECT_ACCOUNTS_SECTION_ID,
    hostScope: { kind: 'local' }
  })
  expect(openSettingsPage).toHaveBeenCalledTimes(1)
})
