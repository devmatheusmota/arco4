import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { defineFixture } from '../../component-fixtures/component-fixture'
import type {
  ArcoBoardOpenFrontResult,
  ArcoBoardSnapshot
} from '../../../../shared/arco-board/arco-board-ipc-types'
import type { BoardProject, TodoItem } from '../../../../shared/arco-board/task-types'
import { escutaItems } from './arco-board-fixture-escuta'
import { leitorFront, releaseFront } from './arco-board-fixture-front'
import type { ArcoBoardApi } from '../../../../preload/api/arco-board/arco-board-api'
import ArcoBoardPage from './ArcoBoardPage'

const at = Date.UTC(2026, 11, 2, 14, 30)
// Ages relative to the day the shot is taken, so every Today section has its rows on any date.
const DAY = 86_400_000
const now = Date.now()
const daysAgo = (days: number) => now - days * DAY
const inDays = (days: number) => {
  const date = new Date(now + days * DAY)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const projects: BoardProject[] = [
  { id: 'p-api', name: 'API', defaultCwd: '/work/api', createdAt: at },
  { id: 'p-web', name: 'WEB 2.0', defaultCwd: '/work/web', createdAt: at }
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

const openFronts = { worktreesByRepo: { api: [leitorFront, releaseFront] } }

const todos: TodoItem[] = [
  task('a0b1c2d3', {
    title: '[RELEASE] deploy da semana',
    kind: 'release',
    status: 'release_assembling',
    priority: 'high',
    projectId: 'p-api',
    step: 'rodar /release-semver na branch da release',
    dueAt: inDays(0),
    adoRef: {
      org: 'acme',
      project: 'API',
      workItemId: 0,
      prs: [11650, 11651, 11652, 11653].map((id) => ({ id, repository: 'API' }))
    },
    session: { id: releaseFront.id, agent: 'claude', name: 'Release', linkedAt: at }
  }),
  task('a1b2c3d4', {
    title: '[TASK] leitor de planilha por empresa',
    kind: 'task',
    status: 'task_in_progress',
    priority: 'high',
    projectId: 'p-api',
    tags: ['leitor', 'empresas'],
    notes:
      '## Contexto\n\nO leitor precisa aceitar a planilha **por empresa**.\n\n- [ ] Ajustar o parser\n- [x] Conferir com a Carol\n\nVer `src/reader/sheet.ts`.',
    adoRef: {
      org: 'acme',
      project: 'API',
      workItemId: 24521,
      prs: [{ id: 11602, repository: 'API' }]
    },
    session: {
      id: 'tab-1:6f1c2a52-7d5e-4b8a-9b1a-2c3d4e5f6a7b',
      agent: 'claude',
      name: 'Leitor de planilha',
      linkedAt: at
    }
  }),
  task('b9c0d1e2', {
    title: '[TASK] migration do leitor por empresa',
    kind: 'task',
    status: 'task_in_progress',
    projectId: 'p-api',
    parentId: 'a1b2c3d40000000000000000'
  }),
  task('b2c3d4e5', {
    title: '[REVIEW] PR 11640 limite de aparelhos no app',
    kind: 'review',
    status: 'review_pending',
    priority: 'high',
    projectId: 'p-api',
    tags: ['review'],
    adoRef: {
      org: 'acme',
      project: 'API',
      workItemId: 2615,
      prs: [{ id: 11640, repository: 'frontend' }]
    }
  }),
  task('c1d2e3f4', {
    title: '[TASK] revisar o PDI e marcar a conversa com o gestor',
    kind: 'task',
    status: 'task_todo',
    person: 'gestor',
    step: 'mandar ao gestor o horário da conversa'
  }),
  task('c5d6e7f8', {
    title: '[TASK] responder o pedido de acesso ao relatório',
    kind: 'task',
    status: 'task_todo',
    projectId: 'p-api',
    person: 'Bob',
    step: 'responder o Bob no Teams',
    dueAt: inDays(0)
  }),
  task('c7d8e9f0', {
    title: '[RESEARCH] HU22 gerar descrições com IA',
    kind: 'refinement',
    status: 'refinement_waiting_pm',
    projectId: 'p-web',
    person: 'PM',
    wait: { on: 'item', ref: '#25457', since: daysAgo(8) },
    adoRef: { org: 'acme', project: 'WEB', workItemId: 24522 }
  }),
  task('c9d0e1f2', {
    title: '[SPEC] HU40 agendar envio de relatório',
    kind: 'refinement',
    status: 'refinement_waiting_pm',
    projectId: 'p-web',
    wait: { on: 'event', what: 'tag PAUSADO sair do card', since: daysAgo(20) }
  }),
  task('d1e2f3a4', {
    title: '[SPEC] HU07 visualizar pedido',
    kind: 'refinement',
    status: 'refinement_waiting_pm',
    projectId: 'p-web',
    person: 'PM',
    wait: { on: 'answer', since: daysAgo(6) },
    step: 'cobrar a PM na pergunta da justificativa'
  }),
  task('d3e4f5a6', {
    title: '[TASK] limpar os rascunhos antigos',
    kind: 'task',
    status: 'task_todo',
    priority: 'low',
    projectId: 'p-api'
  }),
  task('d5e6f7a8', {
    title: '[TASKS] quebrar o card de notificações',
    kind: 'refinement',
    status: 'refinement_ready',
    projectId: 'p-web',
    step: 'rodar /tasks-sp no card de notificações'
  }),
  task('f6a7b8c9', {
    title: '[INVESTIGAR] 500 no endpoint de notas',
    kind: 'investigation',
    status: 'investigation_open',
    projectId: 'p-api'
  }),
  task('c3d4e5f6', {
    title: '[MEU PR] 4590 permissionamento do menu lateral',
    kind: 'pr',
    status: 'pr_waiting_review',
    priority: 'high',
    projectId: 'p-web',
    person: 'Dave',
    tags: ['menu'],
    adoRef: { org: 'acme', project: 'WEB', workItemId: 0, prs: [{ id: 4590 }] }
  }),
  task('d4e5f6a7', {
    title: '[SPEC] HU32 relatório de vendas',
    kind: 'refinement',
    status: 'refinement_waiting_pm',
    priority: 'low',
    projectId: 'p-web',
    person: 'PM',
    followUpAt: inDays(8)
  }),
  task('e1f2a3b4', {
    title: '[TASK] cancelamento da assinatura de TV',
    kind: 'task',
    status: 'task_blocked',
    person: 'operadora'
  }),
  task('e5f6a7b8', { title: 'atualizar dotfiles', status: 'paused' }),
  task('f1a2b3c4', {
    title: '[TASK] retomar os envios da campanha',
    kind: 'task',
    status: 'paused',
    followUpAt: inDays(0)
  }),
  task('f5a6b7c8', {
    title: '[TASK] renovar o certificado do domínio',
    kind: 'task',
    status: 'paused',
    followUpAt: inDays(9)
  }),
  task('a7b8c9d0', {
    title: '[TASK] exportar CSV de frequência',
    kind: 'task',
    status: 'done',
    completed: true,
    completedAt: at,
    projectId: 'p-web'
  })
]

const stageSince: Record<string, number> = {
  a1b2c3d40000000000000000: daysAgo(5),
  b9c0d1e20000000000000000: daysAgo(1),
  b2c3d4e50000000000000000: daysAgo(0),
  c1d2e3f40000000000000000: daysAgo(3),
  f6a7b8c90000000000000000: daysAgo(4),
  c3d4e5f60000000000000000: daysAgo(10),
  d4e5f6a70000000000000000: daysAgo(2),
  e1f2a3b40000000000000000: daysAgo(0),
  c5d6e7f80000000000000000: daysAgo(1),
  c7d8e9f00000000000000000: daysAgo(8),
  c9d0e1f20000000000000000: daysAgo(20),
  d1e2f3a40000000000000000: daysAgo(6),
  d3e4f5a60000000000000000: daysAgo(12),
  d5e6f7a80000000000000000: daysAgo(2),
  e5f6a7b80000000000000000: daysAgo(31),
  f1a2b3c40000000000000000: daysAgo(6),
  f5a6b7c80000000000000000: daysAgo(2)
}

const snapshot: ArcoBoardSnapshot = { revision: 1, todos, projects, approvals: [], stageSince }

function installFakeBoard(): void {
  const api: ArcoBoardApi = {
    getSnapshot: async () => snapshot,
    runRoute: async () => ({ ok: true }),
    openFront: async (): Promise<ArcoBoardOpenFrontResult> => ({ ok: false, message: 'fixture' }),
    getAdoWorkItem: async () => null,
    resolveAdoReference: async () => ({ url: null, label: null }),
    getAdoPullRequestReview: async () => null,
    onAdoPullRequestReview: () => () => undefined,
    answerApproval: async () => ({ ok: true }),
    concludeFront: async () => ({ ok: true }),
    getEscutaInbox: async () => ({ available: true, items: escutaItems }),
    actOnEscutaItem: async () => ({ ok: true }),
    getSyncState: async () => ({ status: 'idle', lastRunAt: now - 40 * 60_000 }),
    startSync: async () => ({ status: 'running', startedAt: Date.now() }),
    onSyncChanged: () => () => undefined,
    onChanged: () => () => undefined
  }
  window.api.arcoBoard = api
}

export const list = defineFixture({
  width: 1280,
  store: openFronts,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[860px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: (frame) => showView(frame, 'Today')
})

export const detail = defineFixture({
  width: 1100,
  store: openFronts,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[640px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: async (frame) => {
    await showView(frame, 'Today')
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

const inPortuguese = { settings: { ...getDefaultSettings('/tmp'), uiLanguage: 'pt' as const } }

/** The page remembers its view between fixtures of one session: each one picks its own. */
async function showView(frame: HTMLElement, label: string): Promise<void> {
  await waitFor(() => frame.querySelector('[data-arco-board-list], [role="tablist"]'))
  clickText(frame, '[role="tab"], [role="radio"], button', label)
  await new Promise((resolve) => setTimeout(resolve, 30))
}

function clickText(root: ParentNode, selector: string, text: string): boolean {
  const target = [...root.querySelectorAll<HTMLElement>(selector)].find((element) =>
    element.textContent?.includes(text)
  )
  target?.click()
  return Boolean(target)
}

/** Hoje in Portuguese, the folded sections open and his own folded to make room. */
export const todayOpen = defineFixture({
  width: 1280,
  store: inPortuguese,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[980px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: async (frame) => {
    await showView(frame, 'Hoje')
    clickText(frame, '[data-arco-board-list] button[aria-expanded="true"]', 'Sua vez')
    clickText(frame, '[data-arco-board-list] button[aria-expanded="false"]', 'Esperando')
    clickText(frame, '[data-arco-board-list] button[aria-expanded="false"]', 'Guardadas')
    await waitFor(() =>
      [...frame.querySelectorAll('[role="listitem"]')].find((item) =>
        item.textContent?.toLowerCase().includes('dotfiles')
      )
    )
  }
})

export const byProject = defineFixture({
  width: 1280,
  store: inPortuguese,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[760px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: async (frame) => {
    await showView(frame, 'Por projeto')
    await waitFor(() =>
      [...frame.querySelectorAll('[data-arco-board-list] button')].find((item) =>
        item.textContent?.includes('Sem projeto')
      )
    )
  }
})

/** "Começar" on a task without a project asks how. */
export const startWithoutProject = defineFixture({
  width: 1280,
  store: inPortuguese,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[760px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: async (frame) => {
    await showView(frame, 'Hoje')
    frame.querySelector<HTMLButtonElement>('button[aria-label^="Começar Revisar o PDI"]')?.click()
    await waitFor(() => document.querySelector('[role="dialog"]'))
  }
})

export const chase = defineFixture({
  width: 1280,
  store: inPortuguese,
  setup: installFakeBoard,
  render: () => (
    <div className="flex h-[760px]">
      <ArcoBoardPage />
    </div>
  ),
  interact: async (frame) => {
    await showView(frame, 'Hoje')
    frame.querySelector<HTMLButtonElement>('button[aria-label^="Cobrar "]')?.click()
    await waitFor(() => document.querySelector('[role="dialog"]'))
  }
})
