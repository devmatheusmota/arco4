import {
  isPathInsideOrEqual,
  normalizeRuntimePathForComparison
} from '../file-access/cross-platform-path'

export type ClaudeProjectBinding = { projectPath: string; accountId: string | null }

/**
 * The binding that owns a terminal: the most specific bound project containing any of its paths
 * (repo root, worktree, cwd), so a worktree outside its repo still follows the repo's account.
 */
export function resolveClaudeProjectBinding(
  bindings: Readonly<Record<string, string | null>>,
  paths: readonly (string | null | undefined)[]
): ClaudeProjectBinding | null {
  const candidates = paths.filter((path): path is string => Boolean(path?.trim()))
  let best: ClaudeProjectBinding | null = null
  let bestLength = -1
  for (const [projectPath, accountId] of Object.entries(bindings)) {
    if (!projectPath.trim() || !candidates.some((path) => isPathInsideOrEqual(projectPath, path))) {
      continue
    }
    const length = normalizeRuntimePathForComparison(projectPath).length
    if (length > bestLength) {
      best = { projectPath, accountId }
      bestLength = length
    }
  }
  return best
}

/** The stored key for a project path, so one folder never holds two bindings. */
export function findClaudeProjectBindingKey(
  bindings: Readonly<Record<string, string | null>>,
  projectPath: string
): string | null {
  const wanted = normalizeRuntimePathForComparison(projectPath)
  return (
    Object.keys(bindings).find((key) => normalizeRuntimePathForComparison(key) === wanted) ?? null
  )
}
