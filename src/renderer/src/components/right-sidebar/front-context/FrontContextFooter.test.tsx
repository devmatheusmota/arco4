// @vitest-environment happy-dom

import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { TodoItem } from '../../../../../shared/arco-board/task-types'
import type { FrontContext, FrontPullRequest, FrontWorkItem } from './front-context-selection'
import { FrontContextSection } from './FrontContextFooter'

const PR_URL = 'https://dev.azure.com/emr/Plataforma/_git/emr-gestao/pullrequest/4521'
const WORK_ITEM_URL = 'https://dev.azure.com/emr/Plataforma/_workitems/edit/25751'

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

const workItemRead: FrontWorkItem = {
  id: 25751,
  url: WORK_ITEM_URL,
  type: 'Task',
  title: 'Filtro por turma',
  state: 'Active'
}

const workItemUnread: FrontWorkItem = { ...workItemRead, type: null, title: null, state: null }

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
  const onOpenUrl = vi.fn()
  const { container } = render(
    <TooltipProvider>
      <FrontContextSection context={context} onOpenTask={onOpenTask} onOpenUrl={onOpenUrl} />
    </TooltipProvider>
  )
  const row = (name: string) => container.querySelector(`[data-front-context-row="${name}"]`)
  return { container, row, onOpenTask, onOpenUrl }
}

describe('FrontContextSection', () => {
  it('shows the task, the work item read from Azure DevOps and the PR, each opening its page', () => {
    const { row, onOpenTask, onOpenUrl } = renderSection({
      task,
      workItem: workItemRead,
      pullRequest
    })
    expect(row('task')!.textContent).toContain('Filtro por turma no relatório')
    expect(row('task')!.textContent).toContain('PR · Waiting on review')
    const workItemLink = row('work-item')!.querySelector('a')!
    expect(workItemLink.textContent).toBe('Task #25751')
    expect(workItemLink.getAttribute('href')).toBe(WORK_ITEM_URL)
    expect(row('work-item')!.textContent).toContain('Active·Filtro por turma')
    const prLink = row('pr')!.querySelector('a')!
    expect(prLink.getAttribute('href')).toBe(PR_URL)
    expect(prLink.textContent).toBe('PR !4521·emr-gestao')
    expect(row('pr')!.textContent).toContain('Open')

    fireEvent.click(row('task')!.querySelector('button')!)
    expect(onOpenTask).toHaveBeenCalledWith('todo-1')
    fireEvent.click(workItemLink)
    expect(onOpenUrl).toHaveBeenCalledWith(WORK_ITEM_URL)
    fireEvent.click(prLink)
    expect(onOpenUrl).toHaveBeenCalledWith(PR_URL)
  })

  it('names an unread work item by number only, with no title line', () => {
    const { row } = renderSection({ task, workItem: workItemUnread, pullRequest: null })
    expect(row('work-item')!.textContent).toBe('Work item #25751')
    expect(row('pr')).toBeNull()
  })

  it('shows only the task when the front has no work item and no PR', () => {
    const { row } = renderSection({ task, workItem: null, pullRequest: null })
    expect(row('task')).not.toBeNull()
    expect(row('work-item')).toBeNull()
    expect(row('pr')).toBeNull()
  })

  it('shows only the PR, without a state line until the app has read it', () => {
    const { row } = renderSection({
      task: null,
      workItem: null,
      pullRequest: { ...pullRequest, state: null, title: null }
    })
    expect(row('task')).toBeNull()
    expect(row('work-item')).toBeNull()
    expect(row('pr')!.textContent).toBe('PR !4521·emr-gestao')
  })

  it('renders nothing for a front with none of the three', () => {
    const { container } = renderSection(null)
    expect(container.querySelector('[data-front-context]')).toBeNull()
  })
})
