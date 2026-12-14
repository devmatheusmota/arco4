// One review task per PR: the sync reopens the same one when the author moves, so a second only
// sends him back to a PR he already answered. Refused here because agents file tasks too.
import { hyphenated, todoStatusOf } from '../../shared/arco-board/task-kinds'
import type { TodoItem } from '../../shared/arco-board/task-types'

type ReviewTask = Pick<TodoItem, 'title' | 'kind' | 'adoRef' | 'projectId'>

const TITLE_PR = /\bPR\s*!?(\d{1,7})\b/i

function pullRequestIds(task: ReviewTask): Set<number> {
  const titled = TITLE_PR.exec(task.title)
  return new Set([
    ...(task.adoRef?.prs ?? []).map((pr) => pr.id),
    ...(titled ? [Number(titled[1])] : [])
  ])
}

/** PR numbers repeat across hosts: the org tells them apart, or the project when a task has no link. */
function sameHost(one: ReviewTask, other: ReviewTask): boolean {
  return one.adoRef && other.adoRef
    ? one.adoRef.org.toLowerCase() === other.adoRef.org.toLowerCase()
    : one.projectId === other.projectId
}

/** The review task, open or done, that already covers one of this task's PRs; an open one first. */
export function reviewTaskOfSamePr(
  task: ReviewTask,
  todos: readonly TodoItem[]
): { todo: TodoItem; pr: number } | null {
  if (task.kind !== 'review') {
    return null
  }
  const wanted = pullRequestIds(task)
  const matches = todos.flatMap((todo) => {
    const pr =
      todo.kind === 'review' && sameHost(task, todo)
        ? [...pullRequestIds(todo)].find((id) => wanted.has(id))
        : undefined
    return pr === undefined ? [] : [{ todo, pr }]
  })
  return (
    matches.sort(
      (a, b) =>
        Number(a.todo.completed) - Number(b.todo.completed) || b.todo.createdAt - a.todo.createdAt
    )[0] ?? null
  )
}

export function reviewDuplicateProblem(
  task: ReviewTask,
  todos: readonly TodoItem[]
): string | null {
  const found = reviewTaskOfSamePr(task, todos)
  if (!found) {
    return null
  }
  const ref = found.todo.id.slice(0, 8)
  const next = found.todo.completed
    ? `Feita fica feita enquanto a vez é do autor; se voltou para você: orca todo edit ${ref} --status review-rereview`
    : `Use a mesma: orca todo edit ${ref} --append-notes "..."`
  return `O PR !${found.pr} já tem tarefa de review: ${ref} (${hyphenated(todoStatusOf(found.todo))}) "${found.todo.title}". ${next}`
}
