// Azure DevOps reference on a task: work item plus pull requests (Arco 3 src/lib/adoRef.ts behaviour).
import { isJsonRecord } from './json-record'
import type { AdoPullRequest, TodoAdoRef } from './task-types'

export type AdoRefDefaults = { org?: string; project?: string; repository?: string }

const WORK_ITEM_URL = new RegExp(
  '^https?://dev\\.azure\\.com/([^/]+)/([^/]+)/(?:_workitems/edit|_boards/board/[^/]+/backlogs)/(\\d+)',
  'i'
)
const PR_URL = new RegExp(
  '^https?://dev\\.azure\\.com/([^/]+)/([^/]+)/_git/([^/]+)/pullrequest/(\\d+)',
  'i'
)
const SHORT_REF = /^([!#])?(\d{1,7})$/
const ORG_PROJECT_ID = /^([^/#]+)\/([^#!]+)([#!])(\d{1,7})$/

function decodeSlug(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, '%20'))
  } catch {
    return value
  }
}

function pullRequest(id: number, project?: string, repository?: string): AdoPullRequest {
  return { id, ...(project ? { project } : {}), ...(repository ? { repository } : {}) }
}

/** URL of a PR or work item, `org/project#id`, `org/project!id`, or a bare id with defaults. */
export function parseAdoRef(input: string, defaults: AdoRefDefaults = {}): TodoAdoRef | null {
  const value = typeof input === 'string' ? input.trim() : ''
  if (!value) {
    return null
  }
  const pr = PR_URL.exec(value)
  if (pr) {
    const project = decodeSlug(pr[2])
    return {
      org: decodeSlug(pr[1]),
      project,
      workItemId: 0,
      prs: [{ id: Number(pr[4]), repository: decodeSlug(pr[3]), project }]
    }
  }
  const workItem = WORK_ITEM_URL.exec(value)
  if (workItem) {
    return {
      org: decodeSlug(workItem[1]),
      project: decodeSlug(workItem[2]),
      workItemId: Number(workItem[3])
    }
  }
  const compact = ORG_PROJECT_ID.exec(value)
  if (compact) {
    const [, org, project, marker, id] = compact
    if (marker === '!') {
      return {
        org: decodeSlug(org),
        project: project.trim(),
        workItemId: 0,
        prs: [pullRequest(Number(id), project.trim(), defaults.repository)]
      }
    }
    return { org: decodeSlug(org), project: project.trim(), workItemId: Number(id) }
  }
  const short = SHORT_REF.exec(value)
  if (short) {
    if (!defaults.org || !defaults.project) {
      return null
    }
    const [, marker, id] = short
    if (marker === '!') {
      return {
        org: defaults.org,
        project: defaults.project,
        workItemId: 0,
        prs: [pullRequest(Number(id), defaults.project, defaults.repository)]
      }
    }
    return { org: defaults.org, project: defaults.project, workItemId: Number(id) }
  }
  return null
}

function mergePullRequests(
  base: AdoPullRequest[] = [],
  next: AdoPullRequest[] = []
): AdoPullRequest[] {
  const byId = new Map<number, AdoPullRequest>()
  for (const pr of [...base, ...next]) {
    const current = byId.get(pr.id)
    byId.set(pr.id, current ? { ...current, ...pr } : pr)
  }
  return [...byId.values()]
}

/** Each PR with its project written out, so it survives the ref's own project changing. */
function pullRequestsWithProject(ref: TodoAdoRef | undefined): AdoPullRequest[] {
  return (ref?.prs ?? []).map((pr) => ({ ...pr, project: pr.project ?? ref!.project }))
}

/** PRs accumulate by id, each in its own project; the work item's project wins for the ref. */
export function mergeAdoRef(base: TodoAdoRef | undefined, next: TodoAdoRef): TodoAdoRef {
  if (!base) {
    return next
  }
  const fromWorkItem = [next, base].find((ref) => ref.workItemId > 0)
  const merged: TodoAdoRef = {
    org: next.org || base.org,
    project: fromWorkItem?.project ?? next.project ?? base.project,
    workItemId: next.workItemId || base.workItemId
  }
  const prs = mergePullRequests(pullRequestsWithProject(base), pullRequestsWithProject(next))
  if (prs.length > 0) {
    merged.prs = prs
  }
  return merged
}

function normalizePullRequests(raw: Record<string, unknown>): AdoPullRequest[] {
  const source: unknown[] = Array.isArray(raw.prs)
    ? raw.prs
    : [{ id: raw.prId, repository: raw.repository, project: raw.prProject }]
  const result: AdoPullRequest[] = []
  const seen = new Set<number>()
  for (const entry of source) {
    if (!isJsonRecord(entry)) {
      continue
    }
    const id = typeof entry.id === 'number' && entry.id > 0 ? entry.id : 0
    if (!id || seen.has(id)) {
      continue
    }
    seen.add(id)
    const pr: AdoPullRequest = { id }
    if (typeof entry.repository === 'string' && entry.repository.trim()) {
      pr.repository = entry.repository.trim()
    }
    if (typeof entry.project === 'string' && entry.project.trim()) {
      pr.project = entry.project.trim()
    }
    result.push(pr)
  }
  return result
}

export function normalizeAdoRef(raw: unknown): TodoAdoRef | null {
  if (!isJsonRecord(raw)) {
    return null
  }
  const org = typeof raw.org === 'string' ? raw.org.trim() : ''
  const project = typeof raw.project === 'string' ? raw.project.trim() : ''
  const workItemId = typeof raw.workItemId === 'number' && raw.workItemId >= 0 ? raw.workItemId : 0
  if (!org || !project) {
    return null
  }
  const prs = normalizePullRequests(raw)
  if (workItemId === 0 && prs.length === 0) {
    return null
  }
  const ref: TodoAdoRef = { org, project, workItemId }
  if (prs.length > 0) {
    ref.prs = prs
  }
  return ref
}
