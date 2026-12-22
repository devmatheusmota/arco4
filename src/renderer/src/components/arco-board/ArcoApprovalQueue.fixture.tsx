import { defineFixture } from '../../component-fixtures/component-fixture'
import type { ArcoApprovalRequest } from '../../../../shared/arco-board/approval-types'
import { makeRepo, makeWorktree } from '../worktree-jump/worktree-jump-palette-test-fixtures'
import { ArcoApprovalCard, ArcoApprovalQueue } from './ArcoApprovalQueue'

const WEB = 'repo-1::/abs/web'
const WEB_LEAF = '0f8b6a52-3c1d-4e7a-9b2f-5d4c3e2a1b0c'
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the origin line reads only these fields.
const store = {
  repos: [{ ...makeRepo(), displayName: 'WEB 2.0' }],
  worktreesByRepo: { 'repo-1': [makeWorktree(WEB, 'main', { path: '/abs/web' })] },
  tabsByWorktree: { [WEB]: [{ id: 'tab2', worktreeId: WEB, title: 'Leitor em HML (#24455)' }] }
} as never

const base: ArcoApprovalRequest = {
  id: 'pD3xQ9aLmN2bV7cR1tYuZ',
  createdAt: 1,
  front: { worktreeId: 'repo::/abs/api-a', paneKey: 'tab1:leaf1' },
  taskId: 'todo-1',
  taskTitle: '[PBI] Busca inteligente por categoria',
  action: 'Mensagem no Teams',
  destination: 'Bob Lima',
  text: 'Bob, subi o ajuste do !12611 com o RN-04 conforme a thread do !12563.\nPode dar uma olhada quando der?',
  copyable: true,
  html: null,
  status: 'pending',
  answeredAt: null,
  answerText: null
}

// The first ask's front is gone and the third's tab closed: only Copy and Discard are left.
const live: ArcoApprovalRequest = {
  ...base,
  front: { worktreeId: WEB, paneKey: `tab2:${WEB_LEAF}` }
}

const requests: ArcoApprovalRequest[] = [
  base,
  {
    ...base,
    id: 'kQ8wE2rT5yU1iO9pA3sDf',
    front: { worktreeId: WEB, paneKey: `tab2:${WEB_LEAF}` },
    taskId: null,
    taskTitle: null,
    action: 'Comentário no card 24180',
    destination: 'Azure DevOps',
    copyable: false,
    text: 'PR !12611 aprovado pelo Oscar. Pré-requisito de deploy: rodar a migration 0042 antes do pod catalog.'
  },
  { ...base, id: 'mZ4xC6vB8nM0qW2eR5tYu', front: { worktreeId: WEB, paneKey: `tab9:${WEB_LEAF}` } }
]

export const queue = defineFixture({
  width: 900,
  store,
  render: () => (
    <div className="bg-background">
      <ArcoApprovalQueue requests={requests} />
    </div>
  )
})

export const sidebarCard = defineFixture({
  width: 300,
  store,
  render: () => (
    <div className="bg-sidebar p-3">
      <ArcoApprovalCard request={live} compact />
    </div>
  )
})

export const editing = defineFixture({
  width: 300,
  store,
  render: () => (
    <div className="bg-sidebar p-3">
      <ArcoApprovalCard request={live} compact />
    </div>
  ),
  interact: async (frame) => {
    const edit = [...frame.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Edit')
    )
    edit?.click()
  }
})
