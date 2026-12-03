import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runTodoCli } from '../../shared/arco-board/todo-cli-run'
import { BOARD_ROUTE_NAMES, createBoardRoutes } from './board-routes'
import { detachedSessionDirectory } from './board-session-directory'
import { BoardStore } from './board-store'

describe('arco todo (CLI output contract)', () => {
  let dir: string
  let store: BoardStore
  let out: string[]
  let run: (...argv: string[]) => Promise<string>

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'arco-board-cli-'))
    store = await BoardStore.open(dir)
    store.putProject({
      id: 'projSOA0000000000000x',
      name: 'SOA',
      defaultCwd: '/abs/soa',
      createdAt: 1
    })
    const routes = createBoardRoutes({ store, sessions: detachedSessionDirectory })
    out = []
    run = async (...argv) => {
      out = []
      await runTodoCli(argv.slice(1), {
        // What the listener does: route the payload, answer the CLI's post() contract.
        post: async (route, payload) => {
          const caller = typeof payload.sessionId === 'string' ? payload.sessionId : null
          const name = BOARD_ROUTE_NAMES.find((entry) => entry === route)
          if (!name) {
            throw new Error(`no route ${route}`)
          }
          const answer = routes[name](payload, { callerSessionId: caller })
          if (!answer.ok) {
            throw new Error(answer.message)
          }
          return answer
        },
        env: { ARCO_SESSION_ID: 'paneAAAAAAAAAAAAAAAAA' },
        cwd: '/abs/soa',
        stdinIsTTY: false,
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
      projectId: 'projSOA0000000000000x',
      session: { id: 'paneAAAAAAAAAAAAAAAAA', cwd: '/abs/soa' }
    })

    await run(
      'todo',
      'edit',
      id.slice(0, 8),
      '--ado',
      'https://dev.azure.com/org/SOA/_git/SOA/pullrequest/12538'
    )
    await run(
      'todo',
      'edit',
      id.slice(0, 8),
      '--ado',
      'https://dev.azure.com/org/Plataforma%20EMR/_workitems/edit/25406',
      '--append-notes',
      'linha'
    )
    expect(store.todos[0].adoRef).toEqual({
      org: 'org',
      project: 'Plataforma EMR',
      workItemId: 25406,
      prs: [{ id: 12538, repository: 'SOA', project: 'SOA' }]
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
      `${id.slice(0, 8)}  task-in-progress  [TASK] revisar deploy  #pr  @paneAAAA\n`
    )
    const shown = JSON.parse(await run('todo', 'show', id, '--json'))
    expect(shown).toMatchObject({ id, notes: 'linha', sessionId: 'paneAAAAAAAAAAAAAAAAA' })
    const createdAt = new Date(store.todos[0].createdAt).toISOString()
    expect(await run('todo', 'show', id)).toBe(
      [
        `id          ${id}`,
        'titulo      [TASK] revisar deploy',
        'tipo        task',
        'status      task-in-progress',
        'prioridade  high',
        'tags        #pr',
        'projeto     SOA',
        'ado         org/Plataforma EMR#25406 !12538 (SOA)',
        'sessao      paneAAAA',
        `criada em   ${createdAt}`,
        'notas',
        '  linha',
        ''
      ].join('\n')
    )
    await run('todo', 'edit', id.slice(0, 8), '--clear-ado')
    expect(store.todos[0]).not.toHaveProperty('adoRef')
  })

  it('refuses mistyped commands instead of filing them as tasks', async () => {
    await expect(run('todo', 'shwo', 'abc')).resolves.toMatch(/^criada {2}/)
    await expect(run('todo', 'show', 'revisar', 'PR')).rejects.toThrow(
      'arco todo show: argumento a mais: PR (trecho do titulo com espaco vai entre aspas)'
    )
    await expect(run('todo', 'status')).rejects.toThrow(
      'arco todo status: informe a tarefa e o status'
    )
    await expect(run('todo', 'done', 'x')).rejects.toThrow(
      'arco todo: subcomando desconhecido: done. Use: list | show | add | edit | status | delete'
    )
    await expect(run('todo', 'r8rxXKOs')).rejects.toThrow(
      'arco todo: "r8rxXKOs" parece o id de uma tarefa, nao um titulo. Use "arco todo show r8rxXKOs" para ver, ou "arco todo add r8rxXKOs" para criar mesmo assim'
    )
    await expect(run('todo', 'add', 'x', '--adoo', '1')).rejects.toThrow(
      'arco todo: opcao desconhecida: --adoo'
    )
    await expect(run('todo', 'list', '--status', 'doing')).rejects.toThrow(
      /^arco todo list: status desconhecido: doing \(use: review-pending/
    )
    await expect(run('todo', 'edit', 'shwo')).rejects.toThrow('arco todo edit: informe o que mudar')
    await expect(run('todo', 'delete', 'shwo')).rejects.toThrow(
      'arco todo delete: sem terminal interativo, use --yes para confirmar'
    )
    const ref = store.todos[0].id.slice(0, 8)
    expect(await run('todo', 'delete', 'shwo', '--yes')).toBe(`apagada  ${ref}  todo  shwo abc\n`)
    expect(await run('todo', 'list')).toBe('nenhuma tarefa\n')
  })
})
