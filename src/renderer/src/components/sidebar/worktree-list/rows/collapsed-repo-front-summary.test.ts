import { describe, expect, it } from 'vitest'
import { summarizeCollapsedRepoFronts } from './collapsed-repo-front-summary'

describe('summarizeCollapsedRepoFronts', () => {
  it('counts open fronts, keeps the loudest state and an open front unread', () => {
    expect(
      summarizeCollapsedRepoFronts([
        { status: 'inactive', isUnread: true },
        { status: 'done', isUnread: false },
        { status: 'working', isUnread: false },
        { status: 'permission', isUnread: false },
        { status: 'active', isUnread: false }
      ])
    ).toEqual({ openCount: 4, status: 'permission', unread: false })
  })

  it('shows a finished, unread front when nothing louder is open', () => {
    expect(
      summarizeCollapsedRepoFronts([
        { status: 'active', isUnread: false },
        { status: 'done', isUnread: true }
      ])
    ).toEqual({ openCount: 2, status: 'done', unread: true })
  })

  it('stays silent when every workspace is inactive', () => {
    expect(summarizeCollapsedRepoFronts([{ status: 'inactive', isUnread: true }])).toEqual({
      openCount: 0,
      status: null,
      unread: false
    })
  })
})
