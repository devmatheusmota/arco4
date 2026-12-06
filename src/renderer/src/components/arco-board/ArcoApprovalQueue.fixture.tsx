import { defineFixture } from '../../component-fixtures/component-fixture'
import type { ArcoApprovalRequest } from '../../../../shared/arco-board/approval-types'
import { ArcoApprovalCard, ArcoApprovalQueue } from './ArcoApprovalQueue'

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

const requests: ArcoApprovalRequest[] = [
  base,
  {
    ...base,
    id: 'kQ8wE2rT5yU1iO9pA3sDf',
    action: 'Comentário no card 24180',
    destination: 'Azure DevOps',
    copyable: false,
    text: 'PR !12611 aprovado pelo Pedro. Pré-requisito de deploy: rodar a migration 0042 antes do pod assessment.'
  }
]

export const queue = defineFixture({
  width: 900,
  render: () => (
    <div className="bg-background">
      <ArcoApprovalQueue requests={requests} />
    </div>
  )
})

export const sidebarCard = defineFixture({
  width: 300,
  render: () => (
    <div className="bg-sidebar p-3">
      <ArcoApprovalCard request={base} compact />
    </div>
  )
})

export const editing = defineFixture({
  width: 300,
  render: () => (
    <div className="bg-sidebar p-3">
      <ArcoApprovalCard request={base} compact />
    </div>
  ),
  interact: async (frame) => {
    const edit = [...frame.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Edit')
    )
    edit?.click()
  }
})
