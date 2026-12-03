// Plugs the board into the arco listener: its routes on /cli/*, the todo_* tools, session_open's
// `todo` and board projects, the board's project and task in session_list, ARCO_PROJECTS_JSON.
import type { ArcoBoard } from '../../arco-board/arco-board'
import { findProject } from '../../arco-board/board-project-resolution'
import { BOARD_ROUTE_NAMES, type BoardRouteName } from '../../arco-board/board-routes'
import type { OrcaRepoRuntime } from '../../arco-board/orca-project-bridge'
import type { BoardMcpTool } from '../../../shared/arco-board/todo-mcp-tools'
import { setArcoProjectsJson } from '../arco-state'
import { registerArcoTools, type ArcoTool } from '../mcp/arco-mcp-tool'
import { registerArcoRoutes, type ArcoRoute } from '../server/arco-routes'
import { setArcoSessionRowExtras } from '../sessions/arco-list-routes'
import { lastArcoView, readArcoView } from '../sessions/arco-orca-snapshot'
import {
  setArcoSessionProjectResolver,
  setArcoSessionTodoLinker,
  type ArcoSessionTodoLinker
} from '../sessions/arco-session-open'
import { seedOrcaSidebarFromBoard } from './arco-board-sidebar-seed'
import {
  boardProjectForOrca,
  boardProjectForPane,
  makeArcoBoardSessionDirectory
} from './arco-board-panes'

function boardRoute(board: ArcoBoard, name: BoardRouteName): ArcoRoute {
  return async (payload, caller) => {
    // Fresh panes for `current`, pa-N and live holders; the board reads them synchronously.
    await readArcoView(caller).catch(() => null)
    return board.routes[name](payload, { callerSessionId: caller.sessionId })
  }
}

function toolOf(tool: BoardMcpTool): ArcoTool {
  return {
    name: tool.name,
    description: tool.description,
    properties: tool.inputSchema.properties,
    ...(tool.inputSchema.required ? { required: tool.inputSchema.required } : {}),
    ...(tool.atLeastOneOf ? { atLeastOneOf: tool.atLeastOneOf } : {}),
    readOnly: tool.annotations.readOnlyHint,
    destructive: tool.annotations.destructiveHint,
    openWorld: tool.annotations.openWorldHint,
    route: tool.route,
    payload: tool.payload,
    result: tool.result
  }
}

function todoLinker(board: ArcoBoard): ArcoSessionTodoLinker {
  return async ({ todo, force }) => {
    const claimed = board.claimTodoForSession(todo, force)
    if ('error' in claimed) {
      return claimed
    }
    const task = claimed.todo
    return {
      title: task.title,
      commit: async ({ paneKey, agent, projectId, name }) => {
        const view = lastArcoView()
        const project = view ? boardProjectForOrca(board, view, projectId) : null
        const now = Date.now()
        const owner = {
          id: paneKey,
          ...(project ? { projectId: project.id } : {}),
          agent,
          ...(name ? { name } : {}),
          linkedAt: now
        }
        const link = { projectId: project?.id ?? '', terminalId: paneKey, agent, startedAt: now }
        const tied = board.bindTodoToSession(task.id, owner, link)
        return {
          data: { todo: tied ?? task },
          message: `Sessão ${agent} criada e ligada a ${task.id.slice(0, 8)} ${task.title}.`
        }
      }
    }
  }
}

export function attachArcoBoard(board: ArcoBoard, repos: OrcaRepoRuntime): void {
  void seedOrcaSidebarFromBoard(board, repos).catch((error) => {
    console.warn('[arco] could not add the imported projects to the sidebar', error)
  })
  board.setSessionDirectory(makeArcoBoardSessionDirectory(board))
  registerArcoRoutes(
    Object.fromEntries(BOARD_ROUTE_NAMES.map((name) => [name, boardRoute(board, name)]))
  )
  registerArcoTools(board.mcpTools.map(toolOf))
  setArcoProjectsJson(board.projectsJsonPath)
  setArcoSessionRowExtras((pane, view) => {
    const project = boardProjectForPane(board, view, pane)
    const todo = board.todoForSession(pane.row.id)
    return {
      ...(project ? { project: project.name, projectId: project.id } : {}),
      ...(todo ? { todo: todo.id, todoTitle: todo.title } : {})
    }
  })
  setArcoSessionProjectResolver(async (ref) => {
    // A name only Orca knows still opens there; a board project gets its directory registered.
    if ('error' in findProject(board.store.projects, ref)) {
      return null
    }
    const ensured = await board.ensureOrcaProject(ref, repos)
    return ensured.ok ? { repoId: ensured.repoId } : { error: ensured.message }
  })
  setArcoSessionTodoLinker(todoLinker(board))
}
