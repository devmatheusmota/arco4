import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { TodoItem } from '../../shared/arco-board/task-types'
import { Arco3ProjectsExport } from './arco3-projects-export'
import { BoardStore } from './board-store'
import { ensureOrcaProject, type OrcaRepoRuntime } from './orca-project-bridge'

const task: TodoItem = {
  id: 'aorOzGxfwrTzc17cf9hp_',
  title: '[MEU PR] 12538',
  completed: false,
  tags: ['pr'],
  priority: 'high',
  kind: 'pr',
  status: 'pr_waiting_hml',
  createdAt: 1
}

describe('Arco 3 projects.json export and Orca project mapping', () => {
  let dir: string
  let store: BoardStore

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'arco-board-export-'))
    store = await BoardStore.open(dir)
    store.putProject({
      id: 'projSOA0000000000000x',
      name: 'SOA',
      defaultCwd: '/abs/soa',
      createdAt: 5
    })
    store.putProject({
      id: 'projOld0000000000000x',
      name: 'Old',
      defaultCwd: '/abs/old',
      createdAt: 6,
      archived: true
    })
    store.addTodo(task, 'cli')
  })

  afterEach(async () => {
    await store.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('writes the fields the board script and the offline listing read, and follows changes', async () => {
    const exporter = new Arco3ProjectsExport(store)
    await exporter.start()
    const read = () => JSON.parse(readFileSync(exporter.path, 'utf8'))
    expect(read()).toMatchObject({
      version: 13,
      projectOrder: ['projSOA0000000000000x', 'projOld0000000000000x'],
      projects: [
        {
          id: 'projSOA0000000000000x',
          name: 'SOA',
          defaultCwd: '/abs/soa',
          mode: 'standard',
          terminals: []
        },
        { id: 'projOld0000000000000x', name: 'Old', defaultCwd: '/abs/old', archived: true }
      ],
      todos: [task],
      activeProjectId: 'projSOA0000000000000x'
    })
    store.updateTodo(task.id, (todo) => ({ ...todo, notes: 'nova' }))
    // Inside the throttle window: close() must still land it.
    await exporter.close()
    expect(read().todos[0].notes).toBe('nova')
  })

  it('registers a project directory in Orca once and records the repo id', async () => {
    const repos: { id: string; path: string }[] = [{ id: 'repo-existing', path: '/abs/old/' }]
    let added = 0
    const runtime: OrcaRepoRuntime = {
      listVisibleRepos: () => repos,
      addRepo: async (path, kind) => {
        added += 1
        const repo = { id: `repo-${kind}-${added}`, path }
        repos.push(repo)
        return repo
      }
    }
    const probe = {
      isDirectory: async (path: string) => path === '/abs/soa',
      isGitCheckout: async () => true
    }
    const [first, concurrent] = await Promise.all([
      ensureOrcaProject(store, 'soa', runtime, probe),
      ensureOrcaProject(store, 'SOA', runtime, probe)
    ])
    expect(first).toMatchObject({ ok: true, repoId: 'repo-git-1', created: true })
    expect(concurrent).toBe(first)
    expect(await ensureOrcaProject(store, 'projSOA', runtime, probe)).toMatchObject({
      created: false,
      repoId: 'repo-git-1'
    })
    expect(added).toBe(1)
    expect(store.projects[0].orcaRepoId).toBe('repo-git-1')
    expect(await ensureOrcaProject(store, 'Old', runtime, probe)).toMatchObject({
      ok: true,
      repoId: 'repo-existing',
      created: false
    })
    store.putProject({
      id: 'projGone000000000000x',
      name: 'Gone',
      defaultCwd: '/abs/gone',
      createdAt: 7
    })
    expect(await ensureOrcaProject(store, 'Gone', runtime, probe)).toEqual({
      ok: false,
      message: 'O diretório /abs/gone do projeto "Gone" não existe neste disco.'
    })
  })
})
