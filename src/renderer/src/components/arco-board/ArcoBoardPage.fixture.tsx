import { defineFixture } from '../../component-fixtures/component-fixture'
import type {
  ArcoBoardOpenFrontResult,
  ArcoBoardSnapshot
} from '../../../../shared/arco-board/arco-board-ipc-types'
import type { BoardProject, TodoItem } from '../../../../shared/arco-board/task-types'
import type { EscutaItem } from '../../../../shared/arco-board/escuta-items'
import type { ArcoBoardApi } from '../../../../preload/api/arco-board/arco-board-api'
import ArcoBoardPage from './ArcoBoardPage'

const at = Date.UTC(2026, 11, 2, 14, 30)

const projects: BoardProject[] = [
  { id: 'p-soa', name: 'SOA', defaultCwd: '/work/soa', createdAt: at },
  { id: 'p-ega', name: 'EGA 2.0', defaultCwd: '/work/ega', createdAt: at }
]

function task(id: string, fields: Partial<TodoItem>): TodoItem {
  return {
    id: `${id}0000000000000000`,
    title: id,
    completed: false,
    tags: [],
    priority: 'normal',
    status: 'todo',
    createdAt: at,
    ...fields
  }
}

const todos: TodoItem[] = [
  task('a1b2c3d4', {
    title: '[TASK] Leitor de gabarito por empresa',
    kind: 'task',
    status: 'task_in_progress',
    priority: 'high',
    projectId: 'p-soa',
    tags: ['leitor', 'b2b'],
    notes:
      '## Contexto\n\nO leitor precisa aceitar a folha **por empresa**.\n\n- [ ] Ajustar o parser\n- [x] Conferir com a Bel\n\nVer `src/reader/sheet.ts`.',
    adoRef: {
      org: 'emr',
      project: 'SOA',
      workItemId: 24521,
      prs: [{ id: 11602, repository: 'SOA' }]
    },
    session: {
      id: 'tab-1:6f1c2a52-7d5e-4b8a-9b1a-2c3d4e5f6a7b',
      agent: 'claude',
      name: 'Leitor de gabarito',
      linkedAt: at
    }
  }),
  task('b9c0d1e2', {
    title: '[TASK] Migration do leitor por empresa',
    kind: 'task',
    status: 'task_in_progress',
    projectId: 'p-soa',
    parentId: 'a1b2c3d40000000000000000'
  }),
  task('b2c3d4e5', {
    title: '[REVIEW] PR do Fábio no MedTest',
    kind: 'review',
    status: 'review_pending',
    projectId: 'p-soa',
    adoRef: {
      org: 'emr',
      project: 'SOA',
      workItemId: 0,
      prs: [{ id: 11640, repository: 'frontend' }]
    }
  }),
  task('c3d4e5f6', {
    title: '[PR] Permissionamento do menu lateral',
    kind: 'pr',
    status: 'pr_waiting_review',
    projectId: 'p-ega',
    tags: ['menu']
  }),
  task('d4e5f6a7', {
    title: '[REFINAMENTO] HU32 relatório de assiduidade',
    kind: 'refinement',
    status: 'refinement_waiting_pm',
    priority: 'low',
    projectId: 'p-ega'
  }),
  task('e5f6a7b8', { title: '[GERAL] Atualizar dotfiles', status: 'todo' }),
  task('f6a7b8c9', {
    title: '[INVESTIGAÇÃO] 500 no endpoint de notas',
    kind: 'investigation',
    status: 'investigation_open',
    priority: 'high',
    projectId: 'p-soa'
  }),
  task('a7b8c9d0', {
    title: '[TASK] Exportar CSV de frequência',
    kind: 'task',
    status: 'done',
    completed: true,
    completedAt: at,
    projectId: 'p-ega'
  })
]

const escutaItems: EscutaItem[] = [
  {
    id: '2026-12-04-3',
    day: '2026-12-04',
    kind: 'me_pediram',
    text: 'Revisar o PR do relatório de assiduidade antes da daily',
    who: 'Lucca',
    time: '10:12',
    due: '2026-12-08',
    evidence: null
  },
  {
    id: '2026-12-04-5',
    day: '2026-12-04',
    kind: 'prometi',
    text: 'Mandar para a Bel o print do leitor por empresa',
    who: 'Bel',
    time: '15:40',
    due: null,
    evidence: null
  },
  {
    id: '2026-12-05-1',
    day: '2026-12-05',
    kind: 'decisao',
    text: 'Migration do leitor sai junto com a release de terça',
    who: null,
    time: '09:30',
    due: null,
    evidence: null
  }
]

const snapshot: ArcoBoardSnapshot = { revision: 1, todos, projects, approvals: [] }

function installFakeBoard(): void {
  const api: ArcoBoardApi = {
    getSnapshot: async () => snapshot,
    runRoute: async () => ({ ok: true }),
    openFront: async (): Promise<ArcoBoardOpenFrontResult> => ({ ok: false, message: 'fixture' }),
    getAdoWorkItem: async () => null,
    getAdoPullRequestReview: async () => null,
    onAdoPullRequestReview: () => () => undefined,
    answerApproval: async () => ({ ok: true }),
    concludeFront: async () => ({ ok: true }),
    getEscutaInbox: async () => ({ available: true, items: escutaItems }),
    actOnEscutaItem: async () => ({ ok: true }),
    onChanged: () => () => undefined
  }
  window.api.arcoBoard = api
}

export const list = defineFixture({
  width: 1100,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[560px]">
      <ArcoBoardPage />
    </div>
  )
})

export const detail = defineFixture({
  width: 1100,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[640px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: async (frame) => {
    const row = await waitFor(() =>
      frame.querySelector<HTMLElement>('[data-arco-board-list] [role="listitem"]')
    )
    row?.click()
    await waitFor(() => frame.querySelector('[data-arco-board-detail] h2'))
  }
})

export const create = defineFixture({
  width: 1100,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[560px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: async (frame) => {
    await waitFor(() => frame.querySelector('[data-arco-board-list]'))
    const buttons = [...frame.querySelectorAll<HTMLButtonElement>('header button')]
    buttons.find((button) => button.textContent?.includes('New task'))?.click()
    await waitFor(() => document.querySelector('[role="dialog"]'))
  }
})

async function waitFor<T>(read: () => T | null): Promise<T | null> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const found = read()
    if (found) {
      return found
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return null
}

export const childDetail = defineFixture({
  width: 1100,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[640px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: async (frame) => {
    const row = await waitFor(() =>
      [...frame.querySelectorAll<HTMLElement>('[data-arco-board-list] [role="listitem"]')].find(
        (item) => item.textContent?.includes('Migration')
      )
    )
    row?.click()
    await waitFor(() => frame.querySelector('[data-arco-board-detail]'))
  }
})
