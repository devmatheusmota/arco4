// @vitest-environment happy-dom

import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { TodoItem } from '../../../../../shared/arco-board/task-types'
import type { FrontContext, FrontPullRequest } from './front-context-selection'
import { FrontContextSection } from './FrontContextFooter'

const PR_URL = 'https://dev.azure.com/emr/Plataforma/_git/emr-gestao/pullrequest/4521'

const task: TodoItem = {
  id: 'todo-1',
  title: 'Filtro por turma no relatório',
  completed: false,
  tags: [],
  priority: 'normal',
  kind: 'pr',
  status: 'pr_waiting_review',
  createdAt: 1
}

const pullRequest: FrontPullRequest = {
  provider: 'azure-devops',
  number: 4521,
  repository: 'emr-gestao',
  url: PR_URL,
  state: 'open',
  title: 'Filtro por turma'
}

function renderSection(context: FrontContext | null) {
  const onOpenTask = vi.fn()
  const onOpenPullRequest = vi.fn()
  const { container } = render(
    <TooltipProvider>
      <FrontContextSection
        context={context}
        onOpenTask={onOpenTask}
        onOpenPullRequest={onOpenPullRequest}
      />
    </TooltipProvider>
  )
  return { container, onOpenTask, onOpenPullRequest }
}

describe('FrontContextSection', () => {
  it('shows the task and the PR, each opening its own place', () => {
    const { container, onOpenTask, onOpenPullRequest } = renderSection({ task, pullRequest })
    const taskRow = container.querySelector('[data-front-context-task]')!
    expect(taskRow.textContent).toContain('Filtro por turma no relatório')
    expect(taskRow.textContent).toContain('PR · Waiting on review')
    const prLink = container.querySelector<HTMLAnchorElement>('[data-front-context-pr] a')!
    expect(prLink.getAttribute('href')).toBe(PR_URL)
    expect(prLink.textContent).toBe('PR !4521·emr-gestao')
    expect(container.querySelector('[data-front-context-pr]')!.textContent).toContain('Open')

    fireEvent.click(taskRow.querySelector('button')!)
    expect(onOpenTask).toHaveBeenCalledWith('todo-1')
    fireEvent.click(prLink)
    expect(onOpenPullRequest).toHaveBeenCalledWith(PR_URL)
  })

  it('shows only the task when the front has no PR', () => {
    const { container } = renderSection({ task, pullRequest: null })
    expect(container.querySelector('[data-front-context-task]')).not.toBeNull()
    expect(container.querySelector('[data-front-context-pr]')).toBeNull()
  })

  it('shows only the PR, without a state line until the app has read it', () => {
    const { container } = renderSection({
      task: null,
      pullRequest: { ...pullRequest, state: null, title: null }
    })
    expect(container.querySelector('[data-front-context-task]')).toBeNull()
    const prRow = container.querySelector('[data-front-context-pr]')!
    expect(prRow.textContent).toBe('PR !4521·emr-gestao')
  })

  it('renders nothing for a front with neither', () => {
    const { container } = renderSection(null)
    expect(container.querySelector('[data-front-context]')).toBeNull()
  })
})
