// Work or personal: a project's mark decides the side of every task filed under it.
import type { BoardArea, BoardProject, TodoItem } from './task-types'

export const BOARD_AREAS: readonly BoardArea[] = ['work', 'personal']

export function isBoardArea(value: unknown): value is BoardArea {
  return value === 'work' || value === 'personal'
}

export function projectArea(project: Pick<BoardProject, 'area'>): BoardArea {
  return project.area === 'work' ? 'work' : 'personal'
}

/** A task without a project, or whose project is gone, is personal. */
export function todoArea(
  todo: Pick<TodoItem, 'projectId'>,
  projects: ReadonlyMap<string, Pick<BoardProject, 'area'>>
): BoardArea {
  const project = todo.projectId ? projects.get(todo.projectId) : undefined
  return project ? projectArea(project) : 'personal'
}
