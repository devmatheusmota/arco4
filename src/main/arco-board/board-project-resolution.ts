// Project lookup by name, id or id prefix, and by the directory a caller stands in (Arco 3 rules).
import { projectArea } from '../../shared/arco-board/board-area'
import type { BoardProject } from '../../shared/arco-board/task-types'

const COMBINING_MARKS = new RegExp('[\\u0300-\\u036f]', 'g')

/** Case and accents folded, so `medtest` names the project called "Medtest". */
export function projectNameKey(name: string): string {
  return name.trim().normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase()
}

function trimSlashes(path: string): string {
  return path.trim().replace(/\/+$/, '') || '/'
}

export function sameCwd(a: string, b: string): boolean {
  return trimSlashes(a) === trimSlashes(b)
}

/** The project whose directory holds `cwd`, the deepest root winning. */
export function projectOwningCwd(
  projects: readonly BoardProject[],
  cwd: string
): BoardProject | null {
  if (!cwd) {
    return null
  }
  const match = projects
    .map((project) => ({ project, root: project.defaultCwd?.trim() ?? '' }))
    .filter(({ root }) => root && (cwd === root || cwd.startsWith(`${root}/`)))
    .sort((a, b) => b.root.length - a.root.length)[0]
  return match?.project ?? null
}

/** Id first, because it is the one handle that is never shared. */
export function describeProject(project: BoardProject): string {
  const where = project.defaultCwd?.trim()
  const details = [
    project.id.slice(0, 8),
    where ? `em ${where}` : '',
    project.archived ? 'arquivado' : ''
  ]
  return `"${project.name}" (${details.filter(Boolean).join(', ')})`
}

export type ProjectLookup = { project: BoardProject } | { error: string }

/** A name that matches nothing is an error, never a reason to guess another project. */
export function findProject(projects: readonly BoardProject[], wanted: string): ProjectLookup {
  const exact = projects.find((project) => project.id === wanted)
  if (exact) {
    return { project: exact }
  }
  const key = projectNameKey(wanted)
  const byName = projects.filter((project) => projectNameKey(project.name) === key)
  const matches =
    byName.length > 0
      ? byName
      : wanted.length >= 3
        ? projects.filter((project) => project.id.startsWith(wanted))
        : []
  if (matches.length === 1) {
    return { project: matches[0] }
  }
  if (matches.length > 1) {
    return {
      error: `"${wanted}" corresponde a ${matches.length} projetos: ${matches.map(describeProject).join('; ')}. Passe o id.`
    }
  }
  return {
    error: `Nenhum projeto atende por "${wanted}". Veja os projetos com orca todo project list, ou crie um com orca todo project add "${wanted}" --cwd <dir>.`
  }
}

/** A project as the CLI and project_list print it. */
export function projectSnapshot(project: BoardProject, current = false) {
  return {
    id: project.id,
    name: project.name,
    defaultCwd: project.defaultCwd?.trim() || null,
    archived: Boolean(project.archived),
    area: projectArea(project),
    current
  }
}
