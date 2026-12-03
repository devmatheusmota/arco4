import { describe, expect, it } from 'vitest'
import type { TodoItem } from '../../../../../shared/arco-board/task-types'
import type { HostedReviewInfo } from '../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { frontPullRequestLabel, selectFrontContext } from './front-context-selection'

const PR_URL = 'https://dev.azure.com/emr/Plataforma/_git/emr-gestao/pullrequest/4521'

function task(overrides: Partial<TodoItem> = {}): TodoItem {
  return {
    id: 'todo-1',
    title: 'Filtro por turma no relatório',
    completed: false,
    tags: [],
    priority: 'normal',
    kind: 'pr',
    status: 'pr_waiting_review',
    createdAt: 1,
    ...overrides
  }
}

const taskWithPr = task({
  adoRef: {
    org: 'emr',
    project: 'Plataforma',
    workItemId: 24521,
    prs: [{ id: 4521, repository: 'emr-gestao' }]
  }
})

function providerReview(overrides: Partial<HostedReviewInfo> = {}): HostedReviewInfo {
  return {
    provider: 'azure-devops',
    number: 4521,
    title: 'Filtro por turma',
    state: 'open',
    url: PR_URL,
    status: 'success',
    updatedAt: '2026-12-03T00:00:00Z',
    mergeable: 'MERGEABLE',
    ...overrides
  }
}

describe('selectFrontContext', () => {
  it('takes the task and the PR the front links, with the task giving the URL and repository', () => {
    const linkedWithoutToken = {
      provider: 'azure-devops' as const,
      number: 4521,
      title: 'PR details unavailable'
    }
    expect(selectFrontContext(taskWithPr, linkedWithoutToken)).toEqual({
      task: taskWithPr,
      pullRequest: {
        provider: 'azure-devops',
        number: 4521,
        repository: 'emr-gestao',
        url: PR_URL,
        state: null,
        title: null
      }
    })
  })

  it('keeps the PR state and title once the app has read the PR', () => {
    expect(selectFrontContext(taskWithPr, providerReview())?.pullRequest).toMatchObject({
      number: 4521,
      repository: 'emr-gestao',
      state: 'open',
      title: 'Filtro por turma',
      status: 'success'
    })
  })

  it('shows only the task when the front has no PR', () => {
    const plain = task()
    expect(selectFrontContext(plain, null)).toEqual({ task: plain, pullRequest: null })
  })

  it('shows only the PR when no task is tied to the front, its repository read from the URL', () => {
    const context = selectFrontContext(null, providerReview({ state: 'merged' }))
    expect(context?.task).toBeNull()
    expect(context?.pullRequest).toMatchObject({
      number: 4521,
      repository: 'emr-gestao',
      url: PR_URL,
      state: 'merged'
    })
  })

  it('is null when the front has neither', () => {
    expect(selectFrontContext(null, null)).toBeNull()
    expect(selectFrontContext(null, { ...providerReview(), provider: 'unsupported' })).toBeNull()
  })

  it("falls back to the task's newest PR when the worktree links none", () => {
    expect(selectFrontContext(taskWithPr, null)?.pullRequest).toEqual({
      provider: 'azure-devops',
      number: 4521,
      repository: 'emr-gestao',
      url: PR_URL,
      state: null,
      title: null
    })
  })
})

describe('frontPullRequestLabel', () => {
  it('uses the Azure DevOps marker for its PRs and # for GitHub', () => {
    const pullRequest = selectFrontContext(null, providerReview())!.pullRequest!
    expect(frontPullRequestLabel(pullRequest)).toBe('PR !4521')
    expect(frontPullRequestLabel({ ...pullRequest, provider: 'github', number: 12 })).toBe('PR #12')
  })
})
