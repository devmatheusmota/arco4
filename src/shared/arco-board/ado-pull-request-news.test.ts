import { expect, it } from 'vitest'
import { mapAdoPullRequestReview } from './ado-pull-request-review'
import { adoPullRequestNews, adoPullRequestSnapshot } from './ado-pull-request-news'

const REF = { org: 'acme', project: 'Plataforma', repository: 'acme-gestao', id: 4521 }
const ME = 'me-guid'

const comment = (id: number, author: string, content = 'ajusta isso') => ({
  id,
  author: { id: author, displayName: author === ME ? 'Eu' : 'Bob' },
  content,
  commentType: 'text',
  publishedDate: '2026-12-06T10:00:00Z'
})

function read(threads: unknown[], reviewers: unknown[], status = 'active') {
  const review = mapAdoPullRequestReview(
    REF,
    { pullRequestId: 4521, title: 'Filtro', status, reviewers, createdBy: { id: ME } },
    { value: threads }
  )
  if (!review) {
    throw new Error('the PR answer did not map')
  }
  return review
}

it('tells each change by someone else once, and never the backlog or the token’s own', () => {
  const bob = { id: 'bob', displayName: 'Bob', vote: 0, isRequired: true }
  const backlog = read(
    [
      { id: 1, status: 'active', comments: [comment(10, 'bob')] },
      // Azure DevOps' own vote note is not a thread anyone wrote.
      { id: 2, status: 'active', comments: [{ ...comment(11, 'bob'), commentType: 'system' }] }
    ],
    [bob]
  )
  expect(backlog.openThreads.map((thread) => thread.id)).toEqual([1])
  expect(adoPullRequestNews(undefined, backlog, ME)).toEqual([])

  const later = read(
    [
      { id: 1, status: 'active', comments: [comment(10, 'bob'), comment(12, 'bob', 'e aqui')] },
      { id: 3, status: 'active', comments: [comment(13, 'bob', 'nome ruim')] },
      { id: 4, status: 'active', comments: [comment(14, ME, 'nota minha')] },
      { id: 5, status: 'fixed', comments: [comment(15, 'bob')] }
    ],
    [
      { ...bob, vote: -5 },
      { id: ME, displayName: 'Eu', vote: 10 }
    ]
  )
  const news = adoPullRequestNews(adoPullRequestSnapshot(backlog), later, ME)
  expect(news).toHaveLength(3)
  expect(news[0]).toContain('Bob respondeu')
  expect(news[1]).toContain('thread nova de Bob')
  expect(news[2]).toBe('Bob marcou como esperando o autor')

  expect(adoPullRequestNews(adoPullRequestSnapshot(later), later, ME)).toEqual([])
  const merged = read([], [{ ...bob, vote: -5 }], 'completed')
  expect(adoPullRequestNews(adoPullRequestSnapshot(later), merged, ME)).toEqual([
    'o PR foi concluído'
  ])
})
