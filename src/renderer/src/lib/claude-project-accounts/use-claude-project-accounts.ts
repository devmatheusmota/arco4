import { useSyncExternalStore } from 'react'
import type { ClaudeProjectAccountsState } from '../../../../shared/claude-project-accounts/claude-project-account-types'

let snapshot: ClaudeProjectAccountsState | null = null
let subscribed = false
const listeners = new Set<() => void>()

function publish(state: ClaudeProjectAccountsState): void {
  snapshot = state
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  const bridge = window.api.claudeProjectAccounts
  if (!subscribed && bridge) {
    subscribed = true
    bridge.onChanged(publish)
    void bridge.getState().then(publish, (error: unknown) => {
      console.error('Failed to load Claude project accounts:', error)
    })
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Null until main answers, and always on the web client, which has no account store. */
export function useClaudeProjectAccounts(): ClaudeProjectAccountsState | null {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null
  )
}
