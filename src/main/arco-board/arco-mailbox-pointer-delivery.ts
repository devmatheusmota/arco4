// Arco: the pointer delivery, minus the notice typed into a Claude session that wakes on its own
// mail through its hook (`orca front mail-wake`); the mail stays unread until that waiter announces it.
import { OrchestrationMailboxPointerDelivery } from '../runtime/orchestration/mailbox/terminal-pointer/mailbox-pointer-delivery'
import type { PointerDeliveryDependencies } from '../runtime/orchestration/mailbox/terminal-pointer/mailbox-pointer-delivery-contract'
import type { OrchestrationMessageWaiter } from '../runtime/orchestration/mailbox/terminal-pointer/mailbox-pointer-eligibility'
import type { OrchestrationMailboxTerminal } from '../runtime/orchestration/mailbox/routing/mailbox-owner'
import { claudeWakesOnMailbox } from './claude-mail-wake'

type DeliverOptions = Parameters<OrchestrationMailboxPointerDelivery<never>['deliver']>[1]

export class ArcoMailboxPointerDelivery<
  TWaiter extends OrchestrationMessageWaiter
> extends OrchestrationMailboxPointerDelivery<TWaiter> {
  private readonly mailboxOwner: PointerDeliveryDependencies<TWaiter>['mailboxOwner']

  constructor(deps: PointerDeliveryDependencies<TWaiter>) {
    super(deps)
    this.mailboxOwner = deps.mailboxOwner
  }

  // Every typed delivery, redrives and parked drains included, passes through deliver().
  override deliver(terminal: OrchestrationMailboxTerminal, options: DeliverOptions): void {
    if (claudeWakesOnMailbox(terminal, options.mailboxHandle, this.mailboxOwner)) {
      return
    }
    super.deliver(terminal, options)
  }
}
