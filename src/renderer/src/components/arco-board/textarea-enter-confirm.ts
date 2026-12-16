import type { KeyboardEvent } from 'react'

/** Enter confirms and Shift+Enter breaks the line, as in a chat box. Stops the event so a
 * dialog's own Ctrl+Enter submit does not run a second time. */
export function confirmOnEnter(
  event: KeyboardEvent<HTMLTextAreaElement>,
  confirm: () => void
): void {
  if (event.key !== 'Enter' || event.shiftKey || event.altKey) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) {
    confirm()
  }
}
