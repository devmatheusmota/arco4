// Arco: a hook-woken Claude holds nothing in its prompt, so screen holds don't delay its queued mail.
import type {
  ImmediateDeliveryHold,
  MailboxDeliveryHold
} from '../runtime/orchestration/mailbox/delivery-hold/mailbox-delivery-hold'
import { OrcaRuntimeWithResolveExitWaiters } from '../runtime/terminal/wait/terminal-wait-settlements'
import { claudeWakesOnMailbox } from './claude-mail-wake'

type HoldOptions = { immediate?: boolean; ownershipOnly?: boolean }

export abstract class ArcoRuntimeWithClaudeMailHold extends OrcaRuntimeWithResolveExitWaiters {
  override readTerminalMailHold(mailbox: string): MailboxDeliveryHold | null
  override readTerminalMailHold(mailbox: string, options: HoldOptions): ImmediateDeliveryHold | null
  override readTerminalMailHold(
    mailbox: string,
    options?: HoldOptions
  ): ImmediateDeliveryHold | null {
    if (!options?.immediate && !options?.ownershipOnly) {
      const terminal = this.orchestrationMailboxDeliveryTarget.resolveTerminal(mailbox)
      if (terminal && claudeWakesOnMailbox(terminal, mailbox, this.orchestrationMailboxOwner)) {
        return null
      }
    }
    return options
      ? super.readTerminalMailHold(mailbox, options)
      : super.readTerminalMailHold(mailbox)
  }
}
