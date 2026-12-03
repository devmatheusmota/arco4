// @vitest-environment happy-dom

import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { FrontReferencePill } from './FrontReferencePill'

describe('FrontReferencePill', () => {
  beforeEach(() => {
    Object.assign(window, { api: { ui: { writeClipboardText: vi.fn(async () => {}) } } })
  })
  afterEach(() => vi.useRealTimers())

  it('shows the reference and copies it on click, with a check for a moment', async () => {
    vi.useFakeTimers()
    const { container } = render(
      <TooltipProvider>
        <FrontReferencePill reference="refinamento-25862" />
      </TooltipProvider>
    )
    const pill = container.querySelector('button[data-front-reference]')!
    expect(pill.textContent).toBe('refinamento-25862')
    expect(pill.getAttribute('aria-label')).toBe('Copy the front reference (refinamento-25862)')
    expect(pill.querySelector('svg')).toBeNull()

    await act(async () => {
      fireEvent.click(pill)
    })
    expect(window.api.ui.writeClipboardText).toHaveBeenCalledWith('refinamento-25862')
    expect(pill.querySelector('svg')).not.toBeNull()

    await act(async () => {
      vi.advanceTimersByTime(1500)
    })
    expect(pill.querySelector('svg')).toBeNull()
  })
})
