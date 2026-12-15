import { defineFixture } from '../../component-fixtures/component-fixture'
import type { ArcoApprovalRequest } from '../../../../shared/arco-board/approval-types'
import { makeRepo, makeWorktree } from '../worktree-jump/worktree-jump-palette-test-fixtures'
import { ArcoApprovalCard, ArcoApprovalQueue } from './ArcoApprovalQueue'

const EGA = 'repo-1::/abs/ega'
const EGA_LEAF = '0f8b6a52-3c1d-4e7a-9b2f-5d4c3e2a1b0c'
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the origin line reads only these fields.
const store = {
  repos: [{ ...makeRepo(), displayName: 'EGA 2.0' }],
  worktreesByRepo: { 'repo-1': [makeWorktree(EGA, 'main', { path: '/abs/ega' })] },
  tabsByWorktree: { [EGA]: [{ id: 'tab2', worktreeId: EGA, title: 'Leitor em HML (#24455)' }] }
} as never

const base: ArcoApprovalRequest = {
  id: 'pD3xQ9aLmN2bV7cR1tYuZ',
  createdAt: 1,
  front: { worktreeId: 'repo::/abs/soa-a', paneKey: 'tab1:leaf1' },
  taskId: 'todo-1',
  taskTitle: '[PBI] Simulado inteligente por subassunto',
  action: 'Mensagem no Teams',
  destination: 'Lucca Ferreira',
  text: 'Lucca, subi o ajuste do !12611 com o RN-04 conforme a thread do !12563.\nPode dar uma olhada quando der?',
  copyable: true,
  html: null,
  status: 'pending',
  answeredAt: null,
  answerText: null
}

// The first ask's front is gone and the third's tab closed: only Copy and Discard are left.
const live: ArcoApprovalRequest = {
  ...base,
  front: { worktreeId: EGA, paneKey: `tab2:${EGA_LEAF}` }
}

const requests: ArcoApprovalRequest[] = [
  base,
  {
    ...base,
    id: 'kQ8wE2rT5yU1iO9pA3sDf',
    front: { worktreeId: EGA, paneKey: `tab2:${EGA_LEAF}` },
    taskId: null,
    taskTitle: null,
    action: 'Comentário no card 24180',
    destination: 'Azure DevOps',
    copyable: false,
    text: 'PR !12611 aprovado pelo Pedro. Pré-requisito de deploy: rodar a migration 0042 antes do pod assessment.'
  },
  { ...base, id: 'mZ4xC6vB8nM0qW2eR5tYu', front: { worktreeId: EGA, paneKey: `tab9:${EGA_LEAF}` } }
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
