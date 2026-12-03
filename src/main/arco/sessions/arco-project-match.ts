// Which project a `project` argument names, or the one that receives work when it is left out.
// The refusals are Arco 3's, word for word.
import { normalizeName } from './arco-session-match'
import { projectOwningDir } from './arco-session-view'
import type { ArcoProjectRow, ArcoView } from './arco-session-types'

export type ProjectMatch = { project: ArcoProjectRow } | { error: string }

const bareId = (id: string): string => id.replace(/^repo:/, '')

function describe(project: ArcoProjectRow): string {
  const where = project.defaultCwd ? `, em ${project.defaultCwd}` : ''
  const archived = project.archived ? ', arquivado' : ''
  return `"${project.name}" (${bareId(project.id).slice(0, 8)}${where}${archived})`
}

export function matchProject(
  view: ArcoView,
  wanted: string | null | undefined,
  callerCwd: string | null
): ProjectMatch {
  const projects = view.projects
  const target = (wanted ?? '').trim()
  if (target) {
    const lowered = normalizeName(target)
    const byName = projects.filter((project) => normalizeName(project.name) === lowered)
    const byId = projects.filter(
      (project) => project.id === target || bareId(project.id) === bareId(target)
    )
    const byPrefix =
      target.length >= 3
        ? projects.filter(
            (project) =>
              project.id.startsWith(target) || bareId(project.id).startsWith(bareId(target))
          )
        : []
    const found = [byId, byName, byPrefix].find((list) => list.length > 0) ?? []
    if (found.length === 1) {
      return { project: found[0]! }
    }
    if (found.length > 1) {
      const listed = found.map(describe).join('; ')
      return { error: `"${target}" corresponde a ${found.length} projetos: ${listed}. Passe o id.` }
    }
    return {
      error: `Nenhum projeto atende por "${target}". Veja os projetos com arco project list, ou crie um com arco project add "${target}" --cwd <dir>.`
    }
  }
  const owner = callerCwd ? projectOwningDir(projects, view.worktrees, callerCwd) : null
  const project = projects.find((item) => item.id === owner) ?? projects[0]
  return project ? { project } : { error: 'Nenhum projeto aberto para receber a sessão.' }
}
