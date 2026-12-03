// Arco 4 task board: boundary for P1 (listener, MCP server, CLI) and P3 (board UI).
//   startArcoBoard({ userDataDir }) -> ArcoBoard, persisted under <userData>/arco-board/.
//   board.routes['todo' | 'todo/list' | 'todo/show' | 'todo/edit' | 'todo/delete' |
//     'project/list' | 'project/add'](params, { callerSessionId }) -> { ok, message?, data? },
//     the Arco 3 /cli/<route> contract; mount them on POST /cli/<route> and the MCP dispatch.
//   TODO_MCP_TOOLS (src/shared/arco-board/todo-mcp-tools.ts): todo_* name/description/inputSchema/
//     annotations + route/payload/result; the server keeps its generic validate and forTools.
//   runTodoCli (src/shared/arco-board/todo-cli-run.ts): `arco todo ...` argv -> post(route) -> stdout.
//   board.setSessionDirectory(P1's panes): resolves `session: "current"`, pa-N and live holders.
//   board.projectsJsonPath: Arco 3 format export for ARCO_PROJECTS_JSON in the panes.
//   board.ensureOrcaProject(ref, runtime): registers the project's directory as an Orca repo once.
import { join } from 'node:path'
import type {
  TodoItem,
  TodoSessionLink,
  TodoSessionOwner
} from '../../shared/arco-board/task-types'
import { TODO_SESSIONS_MAX } from '../../shared/arco-board/task-normalization'
import { TODO_MCP_TOOLS } from '../../shared/arco-board/todo-mcp-tools'
import { importArco3Profile, type Arco3ImportOptions } from './arco3-profile-import'
import { Arco3ProjectsExport } from './arco3-projects-export'
import type { Arco3ImportRecord } from './board-snapshot-codec'
import { createBoardRoutes, type BoardRoute, type BoardRouteName } from './board-routes'
import { detachedSessionDirectory, type BoardSessionDirectory } from './board-session-directory'
import { BoardStore } from './board-store'
import type { BoardRouteDeps } from './todo-add-route'
import {
  ensureOrcaProject,
  type EnsuredOrcaProject,
  type OrcaRepoRuntime
} from './orca-project-bridge'
import { resolveTodo } from './todo-request-checks'

export const ARCO_BOARD_DIR = 'arco-board'

export type ArcoBoardOptions = {
  userDataDir: string
  /** Import the Arco 3 default profile when this board never imported (default true). */
  importArco3OnFirstRun?: boolean
  arco3ProfileFile?: string
}

export type ArcoBoard = {
  store: BoardStore
  routes: Record<BoardRouteName, BoardRoute>
  mcpTools: typeof TODO_MCP_TOOLS
  dir: string
  setSessionDirectory(directory: BoardSessionDirectory): void
  importArco3Profile(options?: Arco3ImportOptions): Promise<Arco3ImportRecord>
  /** Task a pane holds: its `session.id`, else a `sessions[]` jump-back link (session_list `todo`). */
  todoForSession(sessionId: string): TodoItem | null
  /** session_open's `todo`: resolve first so a refusal leaves no orphan pane. */
  claimTodoForSession(ref: string, force: boolean): { todo: TodoItem } | { error: string }
  /** After the pane opened: owner + jump-back link; a task without project takes the pane's. */
  bindTodoToSession(todoId: string, owner: TodoSessionOwner, link: TodoSessionLink): TodoItem | null
  /** Arco 3 format projects.json, kept current; export it to panes as ARCO_PROJECTS_JSON. */
  projectsJsonPath: string
  /** Registers the board project's directory as an Orca repo once (runtime = OrcaRuntimeService). */
  ensureOrcaProject(ref: string, runtime: OrcaRepoRuntime): Promise<EnsuredOrcaProject>
  /** Quit path: lands the pending export synchronously (the journal is already on disk). */
  flushSync(): void
  close(): Promise<void>
}

export async function startArcoBoard(options: ArcoBoardOptions): Promise<ArcoBoard> {
  const dir = join(options.userDataDir, ARCO_BOARD_DIR)
  const store = new BoardStore(dir)
  const deps: BoardRouteDeps = { store, sessions: detachedSessionDirectory }
  const runImport = (importOptions: Arco3ImportOptions = {}) =>
    importArco3Profile(store, { sourceFile: options.arco3ProfileFile, ...importOptions })
  if (options.importArco3OnFirstRun !== false && !store.meta.lastArco3Import) {
    try {
      await runImport()
    } catch (error) {
      console.error('[arco-board] Arco 3 import failed:', error)
    }
  }
  const projectsExport = new Arco3ProjectsExport(store)
  await projectsExport.start()
  return {
    store,
    routes: createBoardRoutes(deps),
    mcpTools: TODO_MCP_TOOLS,
    dir,
    setSessionDirectory: (directory) => {
      deps.sessions = directory
    },
    importArco3Profile: runImport,
    todoForSession: (sessionId) =>
      store.todos.find((todo) => todo.session?.id === sessionId) ??
      store.todos.find((todo) => todo.sessions?.some((link) => link.terminalId === sessionId)) ??
      null,
    claimTodoForSession: (ref, force) => {
      const found = resolveTodo(store, deps.sessions, ref, 'ligar à sessão')
      if ('error' in found) {
        return { error: found.error.message }
      }
      const held = found.todo.session
      if (held && deps.sessions.isOpen(held.id) && !force) {
        const label = held.name ? `${held.id.slice(0, 8)} (${held.name})` : held.id.slice(0, 8)
        return { error: `A tarefa já é da sessão ${label}. Use --force para transferir.` }
      }
      return found
    },
    bindTodoToSession: (todoId, owner, link) =>
      store.updateTodo(todoId, (todo) => {
        const previous = (todo.sessions ?? []).filter(
          (entry) => entry.terminalId !== link.terminalId
        )
        return {
          ...todo,
          session: owner,
          sessions: [link, ...previous].slice(0, TODO_SESSIONS_MAX),
          ...(todo.projectId || !link.projectId ? {} : { projectId: link.projectId })
        }
      }),
    projectsJsonPath: projectsExport.path,
    ensureOrcaProject: (ref, runtime) => ensureOrcaProject(store, ref, runtime),
    flushSync: () => projectsExport.flushSync(),
    close: async () => {
      await projectsExport.close()
      await store.close()
    }
  }
}
