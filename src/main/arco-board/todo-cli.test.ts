import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runTodoCli } from '../../shared/arco-board/todo-cli-run'
import { todoUsage } from '../../shared/arco-board/todo-cli-usage'
import { BOARD_ROUTE_NAMES, createBoardRoutes } from './board-routes'
import { detachedSessionDirectory } from './board-session-directory'
import { BoardStore } from './board-store'

// The terminal `orca todo` runs in: an Orca pane of the worktree (front) /abs/api-a.
const FRONT = 'repo::/abs/api-a'
const PANE = 'tab1:leaf1'

describe('orca todo (CLI output contract)', () => {
  let dir: string
  let store: BoardStore
  let out: string[]
  let run: (...argv: string[]) => Promise<string>

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'arco-board-cli-'))
    store = await BoardStore.open(dir)
    store.putProject({
      id: 'projAPI0000000000000x',
      name: 'API',
      defaultCwd: '/abs/api',
      createdAt: 1
    })
    const routes = createBoardRoutes({ store, sessions: detachedSessionDirectory })
    out = []
    run = async (...argv) => {
      out = []
      await runTodoCli(argv.slice(1), {
        // What board.route does: run the route with the calling front and pane.
        post: async (route, payload) => {
          const name = BOARD_ROUTE_NAMES.find((entry) => entry === route)
          if (!name) {
            throw new Error(`no route ${route}`)
          }
          const answer = routes[name](payload, { callerSessionId: FRONT, callerPaneKey: PANE })
          if (!answer.ok) {
            throw new Error(answer.message)
          }
          return answer
        },
        cwd: '/abs/api',
        stdinIsTTY: false,
        resolveProjectDir: (raw) => raw,
        readText: async () => 'texto do arquivo',
        ask: async () => 'n',
        writeOut: (text) => out.push(text),
        writeErr: (text) => out.push(`ERR:${text}`)
      })
      return out.join('')
    }
  })

  afterEach(async () => {
    await store.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('--person, --follow-up and --project none reach the task; the date lives only in a wait or a pause', async () => {
    const followUp = '2099-06-15'
    await run(
      'todo',
      'add',
      '[TASK] cancelar o plano de saude',
      '--kind',
      'task',
      '--status',
      'task-blocked',
      '--project',
      'none',
      '--person',
      'operadora',
      '--follow-up',
      followUp
    )
    const id = store.todos[0].id
    expect(store.todos[0]).not.toHaveProperty('projectId')
    expect(store.todos[0]).toMatchObject({ person: 'operadora', followUpAt: followUp })
    expect(await run('todo', 'show', id)).toContain(
      `pessoa      operadora\ncobrar em   ${followUp}\n`
    )

    await expect(run('todo', 'edit', id, '--follow-up', '2026-02-30')).rejects.toThrow(
      '--follow-up espera uma data AAAA-MM-DD'
    )
    await expect(run('todo', 'edit', id, '--follow-up', '2020-01-02')).rejects.toThrow('já passou')
    await run('todo', 'edit', id, '--project', 'API')
    await run('todo', 'edit', id, '--project', 'none', '--clear-person')
    expect(store.todos[0]).not.toHaveProperty('projectId')
    expect(store.todos[0]).not.toHaveProperty('person')

    // Waiting to waiting keeps the date; back to his move, the date belonged to the wait.
    await run('todo', 'edit', id, '--kind', 'review', '--status', 'review-waiting-author')
    expect(store.todos[0].followUpAt).toBe(followUp)
    await run('todo', 'status', id, 'review-rereview')
    expect(store.todos[0]).not.toHaveProperty('followUpAt')

    // On his move the board reads no date, so it is refused; paused keeps it as the return day.
    await expect(run('todo', 'edit', id, '--follow-up', followUp)).rejects.toThrow(
      'Em review-rereview a vez é sua'
    )
    expect(store.todos[0]).not.toHaveProperty('followUpAt')
    await run('todo', 'edit', id, '--status', 'paused', '--follow-up', followUp)
    expect(await run('todo', 'show', id)).toContain(`volta em    ${followUp}\n`)
    await run('todo', 'edit', id, '--status', 'review-waiting-author')
    expect(store.todos[0]).not.toHaveProperty('followUpAt')
  })

  it('a wait the sync rewrites keeps its clock; only an owed answer keeps a chase date', async () => {
    await run('todo', 'add', '[SPEC] agendar aplicacao impressa', '--kind', 'refinement')
    await run('todo', 'add', '[TASK] spike da IA de Ensino', '--kind', 'task')
    const [spec, spike] = store.todos
    await expect(run('todo', 'edit', spec.id, '--wait-answer')).rejects.toThrow('--person')

    await run(
      'todo',
      'edit',
      spec.id,
      '--wait-answer',
      '--person',
      'Alice',
      '--follow-up',
      '2099-01-05'
    )
    const since = store.getTodo(spec.id)?.wait?.since
    await run('todo', 'edit', spec.id, '--wait-answer', '--person', 'Alice')
    expect(store.getTodo(spec.id)?.wait).toEqual({ on: 'answer', since })
    expect(store.getTodo(spec.id)?.followUpAt).toBe('2099-01-05')

    await run('todo', 'edit', spec.id, '--wait-item', spike.id.slice(0, 8))
    expect(store.getTodo(spec.id)?.wait).toMatchObject({ on: 'item', ref: spike.id })
    expect(store.getTodo(spec.id)).not.toHaveProperty('followUpAt')
    await expect(run('todo', 'edit', spec.id, '--follow-up', '2099-01-05')).rejects.toThrow(
      'isso não se cobra'
    )
    await expect(run('todo', 'edit', spec.id, '--wait-item', spec.id)).rejects.toThrow('ela mesma')
    await run('todo', 'edit', spec.id, '--wait-event', 'tag PAUSADO sair do #24532')
    await run('todo', 'edit', spec.id, '--clear-wait')
    expect(store.getTodo(spec.id)).not.toHaveProperty('wait')
  })

  it('prints receipts, the table, show and list --json the way skills parse them', async () => {
    const created = await run(
      'todo',
      'add',
      '[TASK] revisar deploy',
      '--kind',
      'task',
      '--tag',
      'pr',
      '--priority',
      'high',
      '--session',
      'current'
    )
    const id = store.todos[0].id
    expect(created).toBe(`criada  ${id.slice(0, 8)}  task-todo  [TASK] revisar deploy  #pr\n`)
    expect(store.todos[0]).toMatchObject({
      projectId: 'projAPI0000000000000x',
      session: { id: FRONT, cwd: '/abs/api' }
    })

    await run(
      'todo',
      'edit',
      id.slice(0, 8),
      '--ado',
      'https://dev.azure.com/org/API/_git/API/pullrequest/12538'
    )
    await run(
      'todo',
      'edit',
      id.slice(0, 8),
      '--ado',
      'https://dev.azure.com/org/Plataforma%20ACME/_workitems/edit/25406',
      '--append-notes',
      'linha'
    )
    expect(store.todos[0].adoRef).toEqual({
      org: 'org',
      project: 'Plataforma ACME',
      workItemId: 25406,
      prs: [{ id: 12538, repository: 'API', project: 'API' }]
    })
    expect(await run('todo', 'status', 'revisar', 'doing')).toBe(
      `doing  ${id.slice(0, 8)}  task-in-progress  [TASK] revisar deploy  #pr\n`
    )
    const json = JSON.parse(await run('todo', 'list', '--json'))
    expect(json).toHaveLength(1)
    expect(json[0]).toMatchObject({
      id,
      status: 'task_in_progress',
      kind: 'task',
      completed: false
    })
    expect(await run('todo', 'list')).toBe(
      `${id.slice(0, 8)}  task-in-progress  [TASK] revisar deploy  #pr  @api-a\n`
    )
    const shown = JSON.parse(await run('todo', 'show', id, '--json'))
    expect(shown).toMatchObject({ id, notes: 'linha', sessionId: FRONT })
    const createdAt = new Date(store.todos[0].createdAt).toISOString()
    expect(await run('todo', 'show', id)).toBe(
      [
        `id          ${id}`,
        'titulo      [TASK] revisar deploy',
        'tipo        task',
        'status      task-in-progress',
        'prioridade  high',
        'tags        #pr',
        'projeto     API',
        'ado         org/Plataforma ACME#25406 !12538 (API)',
        'frente      api-a',
        `criada em   ${createdAt}`,
        'notas',
        '  linha',
        ''
      ].join('\n')
    )
    await run('todo', 'edit', id.slice(0, 8), '--clear-ado')
    expect(store.todos[0]).not.toHaveProperty('adoRef')
  })

  it('links a task to this front and pane, and current finds it from either', async () => {
    await expect(run('todo', 'current')).rejects.toThrow(/^Nenhuma tarefa ligada a esta frente/)
    await run('todo', 'add', 'revisar o card do PR', '--kind', 'review')
    const id = store.todos[0].id
    expect(await run('todo', 'link', 'card do PR')).toBe(
      `ligada  ${id.slice(0, 8)}  review-pending  revisar o card do PR\n`
    )
    expect(store.todos[0]).toMatchObject({
      session: { id: FRONT },
      sessions: [{ terminalId: PANE }]
    })
    expect(JSON.parse(await run('todo', 'current', '--json'))).toMatchObject({
      id,
      sessionId: FRONT
    })
    expect(await run('todo', 'project', 'list')).toBe('* projAPI0  API  /abs/api\n')
  })

  it('refuses mistyped commands instead of filing them as tasks', async () => {
    await expect(run('todo', 'shwo', 'abc')).resolves.toMatch(/^criada {2}/)
    await expect(run('todo', 'show', 'revisar', 'PR')).rejects.toThrow(
      'orca todo show: argumento a mais: PR (trecho do titulo com espaco vai entre aspas)'
    )
    await expect(run('todo', 'status')).rejects.toThrow(
      'orca todo status: informe a tarefa e o status'
    )
    await expect(run('todo', 'done', 'x')).rejects.toThrow(
      'orca todo: subcomando desconhecido: done. Use: list | show | current | link | add | edit | status | delete | project'
    )
    await expect(run('todo', 'r8rxXKOs')).rejects.toThrow(
      'orca todo: "r8rxXKOs" parece o id de uma tarefa, nao um titulo. Use "orca todo show r8rxXKOs" para ver, ou "orca todo add r8rxXKOs" para criar mesmo assim'
    )
    await expect(run('todo', 'add', 'x', '--adoo', '1')).rejects.toThrow(
      'orca todo: opcao desconhecida: --adoo'
    )
    await expect(run('todo', 'list', '--status', 'doing')).rejects.toThrow(
      /^orca todo list: status desconhecido: doing \(use: review-pending/
    )
    await expect(run('todo', 'edit', 'shwo')).rejects.toThrow('orca todo edit: informe o que mudar')
    await expect(run('todo', 'delete', 'shwo')).rejects.toThrow(
      'orca todo delete: sem terminal interativo, use --yes para confirmar'
    )
    const ref = store.todos[0].id.slice(0, 8)
    expect(await run('todo', 'delete', 'shwo', '--yes')).toBe(`apagada  ${ref}  todo  shwo abc\n`)
    expect(await run('todo', 'list')).toBe('nenhuma tarefa\n')
  })

  it('answers --help per subcommand, and a mistyped argument with that usage, without touching the board', async () => {
    expect(await run('todo', 'add', '--help')).toBe(`${todoUsage('add')}\n`)
    expect(await run('todo', 'help', 'rm')).toBe(`${todoUsage('delete')}\n`)
    expect(await run('todo', 'project', 'add', '-h')).toBe(`${todoUsage('project')}\n`)
    expect(await run('todo', '--help')).toContain(todoUsage('edit').split('\n')[0])
    await expect(run('todo', 'edit', 'x', '--hep')).rejects.toThrow(
      `orca todo edit: opcao desconhecida: --hep\n\nuso:\n${todoUsage('edit')}`
    )
    expect(store.todos).toEqual([])
  })
})
