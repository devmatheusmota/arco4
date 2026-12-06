import { RateLimitServiceTargetUsageRead } from './service-target-usage-read'
import type { ClaudeProjectAccountUsageSource } from './service-types'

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

  protected override async refreshIfWatched(): Promise<void> {
    if (this.shouldBackgroundPoll()) {
      // Its own floor decides; a full plan below asks again and finds it already reading.
      this.refreshClaudeProjectAccountUsage(false)
    }
    return super.refreshIfWatched()
  }
}
