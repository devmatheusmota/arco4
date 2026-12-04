// `todo/current` and `todo/link`: the task of the calling front, and tying one to a front. A front
// is an Orca worktree, or a tab on a project's own folder (`session`); the pane that works on it is
// a jump-back link (`sessions[]`).
import { sameFront } from '../../shared/arco-board/front-identity'
import { frontLabel } from '../../shared/arco-board/front-label'
import { TODO_SESSIONS_MAX } from '../../shared/arco-board/task-normalization'
import type { TodoItem, TodoSessionLink } from '../../shared/arco-board/task-types'
import { NO_SESSION_HERE } from './board-session-directory'
import {
  callerScope,
  resolveSessionOwner,
  tabOfPane,
  text,
  type BoardRouteContext,
  type BoardRouteDeps,
  type RouteParams
} from './todo-add-route'
import { failure, resolveTodo, sessionConflict, type BoardRouteResult } from './todo-request-checks'

const isOpenTask = (todo: TodoItem): boolean => todo.status !== 'done' && !todo.completed

function shown(todo: TodoItem, { store }: BoardRouteDeps): BoardRouteResult {
  const project = store.projects.find((item) => item.id === todo.projectId)
  return {
    ok: true,
    data: { todo, projectName: project?.name ?? null, sessionId: todo.session?.id ?? null }
  }
}

/** The pane's own link first, then the front's; an open task before a done one; newest link wins. */
export function handleTodoCurrent(ctx: BoardRouteContext, deps: BoardRouteDeps): BoardRouteResult {
  const front = text(ctx.callerSessionId)
  const pane = text(ctx.callerPaneKey)
  if (!front && !pane) {
    return failure(NO_SESSION_HERE)
  }
  const caller = front
    ? resolveSessionOwner('current', callerScope({}, ctx, deps.sessions), deps.sessions)
    : null
  const callerFront = caller && 'owner' in caller ? caller.owner : null
  const ranked = deps.store.todos
    .map((todo) => {
      const link = pane ? todo.sessions?.find((entry) => entry.terminalId === pane) : undefined
      const held = sameFront(todo.session, callerFront)
      return { todo, link, held }
    })
    .filter(({ link, held }) => link || held)
    .sort(
      (a, b) =>
        Number(isOpenTask(b.todo)) - Number(isOpenTask(a.todo)) ||
        Number(Boolean(b.link)) - Number(Boolean(a.link)) ||
        (b.link?.startedAt ?? b.todo.session?.linkedAt ?? 0) -
          (a.link?.startedAt ?? a.todo.session?.linkedAt ?? 0)
    )
  const found = ranked[0]?.todo
  if (!found) {
    return failure(
      'Nenhuma tarefa ligada a esta frente. Ligue uma com orca todo link <ref>, ou veja o quadro com orca todo list.'
    )
  }
  return shown(found, deps)
}

/**
 * Ties a task to a front: `worktreeId` (else the caller's; on a project's own folder, the pane's
 * tab), plus the pane as a jump-back link.
 * `check` only answers whether the tie would be taken, so a new front can refuse before it opens.
 */
export function handleTodoLink(
  params: RouteParams,
  ctx: BoardRouteContext,
  deps: BoardRouteDeps
): BoardRouteResult {
  const { store, sessions } = deps
  const found = resolveTodo(store, params.ref, 'ligar à frente')
  if ('error' in found) {
    return found.error
  }
  const todo = found.todo
  if (params.check === true) {
    const held = todo.session && sessions.isOpen(todo.session) ? todo.session : null
    if (held && params.force !== true) {
      return failure(
        `A tarefa já é da frente ${frontLabel(held)}. Feche aquela frente, ou ligue esta depois com orca todo link ${todo.id.slice(0, 8)} --force.`
      )
    }
    return shown(todo, deps)
  }
  const worktreeId = text(params.worktreeId)
  const scope = callerScope(params, ctx, sessions)
  // A named front comes with the pane started on it, whose tab is the front on a project folder.
  const resolved = resolveSessionOwner(
    worktreeId || 'current',
    worktreeId
      ? { ...scope, callerSessionId: worktreeId, callerTabId: tabOfPane(params.paneKey) }
      : scope,
    sessions
  )
  if ('error' in resolved) {
    return resolved.error
  }
  const agent = text(params.agent)
  const owner = { ...resolved.owner, ...(agent ? { agent } : {}) }
  const conflict = sessionConflict(todo, owner, params.force === true, sessions)
  if (conflict) {
    return conflict
  }
  const paneKey = text(params.paneKey) || (worktreeId ? '' : text(ctx.callerPaneKey))
  const now = Date.now()
  const link: TodoSessionLink | null = paneKey
    ? { projectId: owner.projectId ?? '', terminalId: paneKey, agent, startedAt: now }
    : null
  const tied = store.updateTodo(todo.id, (current) => ({
    ...current,
    session: owner,
    ...(link
      ? {
          sessions: [
            link,
            ...(current.sessions ?? []).filter((entry) => entry.terminalId !== paneKey)
          ].slice(0, TODO_SESSIONS_MAX)
        }
      : {}),
    ...(current.projectId || !owner.projectId ? {} : { projectId: owner.projectId })
  }))
  const answer = shown(tied ?? todo, deps)
  return answer.ok ? { ...answer, message: 'ligada' } : answer
}
