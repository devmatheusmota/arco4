import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { ArcoAdoPullRequestReview } from '../../../../../shared/arco-board/ado-pull-request-review'
import type { TodoItem } from '../../../../../shared/arco-board/task-types'
import { FrontContextSection } from './FrontContextFooter'
import type { FrontContext } from './front-context-selection'

const PR_URL = 'https://dev.azure.com/acme/API/_git/API/pullrequest/12611'
const ref = { org: 'acme', project: 'API', repository: 'API', id: 12611 }

const task: TodoItem = {
  id: 'todo-1',
  title: 'Busca inteligente por categoria',
  completed: false,
  tags: [],
  priority: 'normal',
  kind: 'pr',
  status: 'pr_changes_requested',
  createdAt: 1,
  adoRef: {
    org: 'acme',
    project: 'API',
    workItemId: 24180,
    prs: [{ id: 12611, repository: 'API' }]
  }
}

const context: FrontContext = {
  task,
  workItem: {
    id: 24180,
    url: null,
    type: 'Product Backlog Item',
    title: task.title,
    state: 'Doing'
  },
  pullRequest: {
    provider: 'azure-devops',
    number: 12611,
    repository: 'API',
    adoRef: ref,
    url: PR_URL,
    state: 'open',
    title: 'Busca inteligente por categoria',
    status: 'success'
  }
}

const thread = (
  id: number,
  author: string,
  filePath: string | null,
  line: number | null,
  text: string,
  comments = 1
) => ({
  id,
  author,
  text,
  filePath,
  line,
  comments,
  lastCommentId: comments,
  lastAuthor: author,
  lastAuthorId: author,
  updatedAt: '2026-12-04T11:32:59Z',
  url: `${PR_URL}?discussionId=${id}`
})

const review: ArcoAdoPullRequestReview = {
  ref,
  title: 'Busca inteligente por categoria',
  state: 'active',
  draft: false,
  url: PR_URL,
  authorId: 'me',
  reviewers: [
    {
      id: 'victor',
      name: 'Victor Neto',
      vote: 'waiting-for-author',
      required: false,
      group: false
    },
    {
      id: 'walter',
      name: 'Walter Reis',
      vote: 'approved-with-suggestions',
      required: false,
      group: false
    },
    { id: 'team', name: '[API]\\Back-end', vote: 'none', required: true, group: true }
  ],
  openThreads: [
    thread(
      80175,
      'Walter Reis',
      '/packages/catalog/src/domain/search/smart-search-category.policy.ts',
      175,
      'Severidade: Médio · o RN-04 implementado aqui não é o que o PRD descreve',
      2
    ),
    thread(80180, 'Victor Neto', null, null, 'Faltou o teste da regra nova no caso sem categoria'),
    thread(
      80190,
      'Victor Neto',
      '/packages/catalog/src/app.module.ts',
      12,
      'Esse provider não precisa ser global'
    ),
    thread(80191, 'Walter Reis', '/packages/catalog/README.md', null, 'Documentar a flag nova')
  ],
  missingRequiredReviewer: true
}

const noop = (): void => undefined

export const prReview = defineFixture({
  width: 300,
  render: () => (
    <div className="bg-sidebar">
      <FrontContextSection context={context} review={review} onOpenTask={noop} onOpenUrl={noop} />
    </div>
  )
})

export const prApproved = defineFixture({
  width: 300,
  render: () => (
    <div className="bg-sidebar">
      <FrontContextSection
        context={context}
        review={{
          ...review,
          reviewers: [
            { id: 'oscar', name: 'Oscar Lima', vote: 'approved', required: true, group: false },
            {
              id: 'carol',
              name: 'Carol Dias',
              vote: 'rejected',
              required: false,
              group: false
            }
          ],
          openThreads: [],
          missingRequiredReviewer: false
        }}
        onOpenTask={noop}
        onOpenUrl={noop}
      />
    </div>
  )
})
