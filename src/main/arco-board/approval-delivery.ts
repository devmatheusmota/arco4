// An ok request reaches him as a desktop notice; his answer reaches the pane that asked, through
// its Orca mailbox, where the agent reads it with `orca orchestration check`.
import { BrowserWindow, Notification } from 'electron'
import {
  approvalAnswerMessage,
  type ArcoApprovalRequest
} from '../../shared/arco-board/approval-types'
import { showDesktopNotification } from '../notifications/desktop-notification'
import { safelyRevealWindow } from '../window/activation/focus-existing-window'
import type { BoardNotice } from './board-notices'
import { frontAgentTerminal, readFrontTerminals } from './board-fronts'
import { orcaRuntimeCall, type OrcaRuntimeCall } from './orca-runtime-call'

const NOTICE_TEXT = 140

async function askingTerminal(
  request: ArcoApprovalRequest,
  call: OrcaRuntimeCall
): Promise<string | null> {
  const { worktreeId, paneKey } = request.front
  if (paneKey) {
    const resolved = await call<{ terminal?: { handle?: string } }>('terminal.resolvePane', {
      paneKey,
      worktreeId
    }).catch(() => null)
    if (resolved?.terminal?.handle) {
      return resolved.terminal.handle
    }
  }
  return frontAgentTerminal(await readFrontTerminals(call), worktreeId)
}

/** False when the asking front has no agent pane left to tell. */
export async function deliverApprovalAnswer(
  request: ArcoApprovalRequest,
  call: OrcaRuntimeCall = orcaRuntimeCall
): Promise<boolean> {
  const handle = await askingTerminal(request, call)
  if (!handle) {
    return false
  }
  await call('orchestration.send', {
    to: handle,
    from: 'arco-board',
    ...approvalAnswerMessage(request)
  })
  return true
}

function revealOnClick(notification: Notification): void {
  notification.on('click', () => {
    const window = BrowserWindow.getAllWindows().find((entry) => !entry.isDestroyed())
    if (window) {
      safelyRevealWindow(window)
    }
  })
}

/** `orca todo notify`: shown as asked, whatever the front's mute says. */
export function showBoardNotice(notice: BoardNotice): void {
  if (!Notification.isSupported()) {
    return
  }
  const notification = new Notification({ title: notice.title, body: notice.body })
  revealOnClick(notification)
  void showDesktopNotification(notification)
}

export function noticeApprovalRequest(request: ArcoApprovalRequest): void {
  if (!Notification.isSupported()) {
    return
  }
  const flat = request.text.replace(/\s+/g, ' ').trim()
  const notification = new Notification({
    title: `Pedido de ok: ${request.action}`,
    body: `${request.destination}: ${flat.length > NOTICE_TEXT ? `${flat.slice(0, NOTICE_TEXT - 1)}…` : flat}`
  })
  revealOnClick(notification)
  void showDesktopNotification(notification)
}
