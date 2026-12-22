import { RateLimitServiceTargetUsageRead } from './service-target-usage-read'
import type { ClaudeProjectAccountUsageSource, FullFetchOptions } from './service-types'

/** Arco 4, desktop only: per-project Claude accounts, whose readings reach every state push. */
export abstract class RateLimitServiceClaudeProjectAccounts extends RateLimitServiceTargetUsageRead {
  setClaudeProjectAccountUsageSource(source: ClaudeProjectAccountUsageSource): void {
    this.claudeProjectAccountUsage = source
    source.onChange(() => this.pushToRenderer())
    // A source installed after the startup cycle still gets its first reading while watched.
    this.claudeProjectAccountsChanged()
  }

  /** The account list changed: publish it, and read a new account while someone watches. */
  claudeProjectAccountsChanged(): void {
    this.pushToRenderer()
    if (this.shouldBackgroundPoll()) {
      this.refreshClaudeProjectAccountUsage(false)
    }
  }

  protected override async fetchAll(
    options?: FullFetchOptions & { startedAt?: number }
  ): Promise<void> {
    this.refreshClaudeProjectAccountUsage(options?.force ?? false)
    return super.fetchAll(options)
  }

  /** Never awaited, so a slow probe cannot hold the queue. */
  private refreshClaudeProjectAccountUsage(force: boolean): void {
    const source = this.claudeProjectAccountUsage
    if (!source || !this.isClaudeOAuthUsageEnabled() || !this.isProviderUsageEnabled('claude')) {
      return
    }
    void source
      .refresh({
        force,
        keepLastReading: (fresh, previous) => this.applyStalePolicy(fresh, previous)
      })
      .catch(() => {})
  }

  protected override async refreshIfWatched(options?: {
    allowVisibleBootstrap?: boolean
  }): Promise<void> {
    if (this.shouldBackgroundPoll()) {
      // Its own floor decides; a full plan below asks again and finds it already reading.
      this.refreshClaudeProjectAccountUsage(false)
    }
    return super.refreshIfWatched(options)
  }
}
