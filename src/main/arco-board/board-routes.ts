// Route table behind Orca's `board.route` RPC (`orca todo`) and the board page.
// Each route answers `{ ok, message?, data? }` exactly as Arco 3's cliBridge did.
import { basename } from 'node:path'
import { BOARD_ROUTE_NAMES, type BoardRouteName } from '../../shared/arco-board/board-route-names'
import { BOARD_AREAS, isBoardArea } from '../../shared/arco-board/board-area'
import type { BoardProject } from '../../shared/arco-board/task-types'
import {
  describeProject,
  findProject,
  projectNameKey,
  projectOwningCwd,
  projectSnapshot,
  sameCwd
} from './board-project-resolution'
import { createTaskId } from './task-id'
import {
  callerScope,
  handleTodoAdd,
  text,
  type BoardRouteContext,
  type BoardRouteDeps,
  type RouteParams
} from './todo-add-route'
import { handleTodoEdit } from './todo-edit-route'
import { handleApprovalAsk, handleApprovalList, handleApprovalWithdraw } from './approval-routes'
import { handleNotify } from './notify-route'
import { handleTodoCurrent, handleTodoLink } from './todo-front-routes'
import { handleTodoPlan } from './todo-plan-route'
import { failure, resolveTodo, type BoardRouteResult } from './todo-request-checks'

export type BoardRoute = (params: RouteParams, ctx: BoardRouteContext) => BoardRouteResult

export { BOARD_ROUTE_NAMES, type BoardRouteName }

function handleTodoList(params: RouteParams, { store }: BoardRouteDeps): BoardRouteResult {
  const wanted = text(params.project)
  if (!wanted) {
    return { ok: true, data: { todos: store.todos } }
  }
  const found = findProject(store.projects, wanted)
  if ('error' in found) {
    return failure(found.error)
  }
  const { project } = found
  return {
    ok: true,
    data: {
      todos: store.todos.filter((todo) => todo.projectId === project.id),
      project: projectSnapshot(project)
    }
  }
}

function handleTodoShow(params: RouteParams, { store }: BoardRouteDeps): BoardRouteResult {
  const found = resolveTodo(store, params.ref, 'mostrar')
  if ('error' in found) {
    return found.error
  }
  const project = store.projects.find((item) => item.id === found.todo.projectId)
  return {
    ok: true,
    data: {
      todo: found.todo,
      projectName: project?.name ?? null,
      sessionId: found.todo.session?.id ?? null
    }
  }
}

function handleTodoDelete(params: RouteParams, { store }: BoardRouteDeps): BoardRouteResult {
  const found = resolveTodo(store, params.ref, 'apagar')
  if ('error' in found) {
    return found.error
  }
  store.deleteTodo(found.todo.id)
  return { ok: true, message: 'apagada', data: { todo: found.todo } }
}

function handleProjectList(
  params: RouteParams,
  ctx: BoardRouteContext,
  { store, sessions }: BoardRouteDeps
): BoardRouteResult {
  const here = projectOwningCwd(store.projects, callerScope(params, ctx, sessions).cwd)
  return {
    ok: true,
    data: {
      projects: store.projects.map((project) => projectSnapshot(project, project.id === here?.id))
    }
  }
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[a-z]:[\\/]/i.test(path) || path.startsWith('\\\\')
}

const AREA_HINT = `Use ${BOARD_AREAS.join(' ou ')}.`

/** Duplicates of directory or name are refused, never reused. */
function handleProjectAdd(params: RouteParams, { store }: BoardRouteDeps): BoardRouteResult {
  if (params.area !== undefined && !isBoardArea(params.area)) {
    return failure(`Área desconhecida: ${String(params.area)}. ${AREA_HINT}`)
  }
  const cwd = text(params.cwd)
  if (!cwd) {
    return failure('Informe o diretório do projeto.')
  }
  if (!isAbsolutePath(cwd)) {
    return failure(`O diretório precisa ser um caminho absoluto: ${cwd}`)
  }
  const name = text(params.name) || basename(cwd)
  if (!name) {
    return failure(`Não deu para tirar um nome de ${cwd}: passe o nome do projeto.`)
  }
  const sameDir = store.projects.find(
    (project) => project.defaultCwd?.trim() && sameCwd(project.defaultCwd, cwd)
  )
  if (sameDir) {
    return failure(
      `O projeto ${describeProject(sameDir)} já aponta para ${cwd}. Use --project "${sameDir.name}" nas tarefas dele.`
    )
  }
  const sameName = store.projects.find(
    (project) => projectNameKey(project.name) === projectNameKey(name)
  )
  if (sameName) {
    return failure(
      `Já existe um projeto chamado ${describeProject(sameName)}. Passe outro nome: orca todo project add <nome> --cwd ${cwd}.`
    )
  }
  const taken = new Set(store.projects.map((project) => project.id.slice(0, 8)))
  const project: BoardProject = {
    id: createTaskId((shortId) => taken.has(shortId)),
    name,
    defaultCwd: cwd,
    createdAt: Date.now(),
    ...(isBoardArea(params.area) ? { area: params.area } : {})
  }
  store.putProject(project)
  return { ok: true, message: 'criado', data: { project: projectSnapshot(project) } }
}

function handleProjectEdit(params: RouteParams, { store }: BoardRouteDeps): BoardRouteResult {
  const wanted = text(params.project)
  if (!wanted) {
    return failure('Informe o projeto: nome, id ou prefixo do id.')
  }
  if (!isBoardArea(params.area)) {
    return failure(`Informe a área com --area. ${AREA_HINT}`)
  }
  const found = findProject(store.projects, wanted)
  if ('error' in found) {
    return failure(found.error)
  }
  const project = store.putProject({ ...found.project, area: params.area })
  return { ok: true, message: 'editado', data: { project: projectSnapshot(project) } }
}

/** Builds the table; a handler that throws still answers, as Arco 3's `answer()` did. */
export function createBoardRoutes(deps: BoardRouteDeps): Record<BoardRouteName, BoardRoute> {
  const guarded =
    (route: BoardRoute): BoardRoute =>
    (params, ctx) => {
      try {
        return route(params ?? {}, ctx)
      } catch (error) {
        return failure(`Falha ao executar o comando: ${String(error).slice(0, 160)}`)
      }
    }
  return {
    todo: guarded((params, ctx) => handleTodoAdd(params, ctx, deps)),
    'todo/list': guarded((params) => handleTodoList(params, deps)),
    'todo/show': guarded((params) => handleTodoShow(params, deps)),
    'todo/edit': guarded((params, ctx) => handleTodoEdit(params, ctx, deps)),
    'todo/delete': guarded((params) => handleTodoDelete(params, deps)),
    'todo/current': guarded((_params, ctx) => handleTodoCurrent(ctx, deps)),
    'todo/link': guarded((params, ctx) => handleTodoLink(params, ctx, deps)),
    'todo/plan': guarded((params) => handleTodoPlan(params, deps)),
    'project/list': guarded((params, ctx) => handleProjectList(params, ctx, deps)),
    'project/add': guarded((params) => handleProjectAdd(params, deps)),
    'project/edit': guarded((params) => handleProjectEdit(params, deps)),
    'approval/ask': guarded((params, ctx) => handleApprovalAsk(params, ctx, deps)),
    'approval/list': guarded((_params, ctx) => handleApprovalList(ctx, deps)),
    'approval/withdraw': guarded((params) => handleApprovalWithdraw(params, deps)),
    notify: guarded((params, ctx) => handleNotify(params, ctx, deps))
  }
}
