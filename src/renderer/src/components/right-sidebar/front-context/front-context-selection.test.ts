import { describe, expect, it } from 'vitest'
import type { TodoItem } from '../../../../../shared/arco-board/task-types'
import type { HostedReviewInfo } from '../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { frontPullRequestLabel, selectFrontContext } from './front-context-selection'

const PR_URL = 'https://dev.azure.com/acme/Plataforma/_git/acme-gestao/pullrequest/4521'
const WORK_ITEM_URL = 'https://dev.azure.com/acme/Plataforma/_workitems/edit/24521'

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
    org: 'acme',
    project: 'Plataforma',
    workItemId: 24521,
    prs: [{ id: 4521, repository: 'acme-gestao' }]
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
      workItem: { id: 24521, url: WORK_ITEM_URL, type: null, title: null, state: null },
      pullRequest: {
        provider: 'azure-devops',
        number: 4521,
        repository: 'acme-gestao',
        adoRef: { org: 'acme', project: 'Plataforma', repository: 'acme-gestao', id: 4521 },
        url: PR_URL,
        state: null,
        title: null
      }
    })
  })

  it('keeps the PR state and title once the app has read the PR', () => {
    expect(selectFrontContext(taskWithPr, providerReview())?.pullRequest).toMatchObject({
      number: 4521,
      repository: 'acme-gestao',
      state: 'open',
      title: 'Filtro por turma',
      status: 'success'
    })
  })

  it('shows only the task when the front has no work item and no PR', () => {
    const plain = task()
    expect(selectFrontContext(plain, null)).toEqual({
      task: plain,
      workItem: null,
      pullRequest: null
    })
  })

  it("takes the work item's type, title and state once Azure DevOps answered", () => {
    const read = { id: 24521, type: 'Task', title: 'Filtro por turma', state: 'Active' }
    expect(selectFrontContext(taskWithPr, null, read)?.workItem).toEqual({
      id: 24521,
      url: WORK_ITEM_URL,
      type: 'Task',
      title: 'Filtro por turma',
      state: 'Active'
    })
  })

  it('keeps only the number when the answer is for another work item', () => {
    const stale = { id: 999, type: 'Bug', title: 'Outro', state: 'New' }
    expect(selectFrontContext(taskWithPr, null, stale)?.workItem).toMatchObject({
      id: 24521,
      type: null,
      title: null
    })
  })

  it('has no work item row for a task whose Azure DevOps link is only a PR', () => {
    const prOnly = task({
      adoRef: { org: 'acme', project: 'Plataforma', workItemId: 0, prs: [{ id: 4521 }] }
    })
    expect(selectFrontContext(prOnly, null)?.workItem).toBeNull()
  })

  it('shows only the PR when no task is tied to the front, its repository read from the URL', () => {
    const context = selectFrontContext(null, providerReview({ state: 'merged' }))
    expect(context?.task).toBeNull()
    expect(context?.pullRequest).toMatchObject({
      number: 4521,
      repository: 'acme-gestao',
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
      repository: 'acme-gestao',
      adoRef: { org: 'acme', project: 'Plataforma', repository: 'acme-gestao', id: 4521 },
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
