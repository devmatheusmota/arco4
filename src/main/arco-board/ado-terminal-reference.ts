// `#25464` and `!12639` printed in a terminal, resolved to the Azure DevOps page they name.
import {
  azureDevOpsTokenConfigured,
  getAzureDevOpsAuthConfig,
  normalizeAzureDevOpsApiBaseUrl,
  requestAzureDevOpsJsonAtBase
} from '../azure-devops/azure-devops-api-request'
import { loadSecretsFileAzureDevOpsPat } from '../azure-devops/azure-devops-secrets-file-pat'
import type {
  ArcoAdoTerminalReference,
  ArcoAdoTerminalReferenceTarget
} from '../../shared/arco-board/arco-board-ipc-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import type { TodoItem } from '../../shared/arco-board/task-types'
import type { BoardMeta } from './board-snapshot-codec'

const FIELDS = 'System.TeamProject,System.WorkItemType,System.Title'
const MAX_TITLE_LENGTH = 120
// Why: a failed or missing read is asked again later; a found item keeps its page for the session.
const RETRY_AFTER_MS = 60_000
const segment = encodeURIComponent

type Read = { target: ArcoAdoTerminalReferenceTarget; final: boolean }
type WorkItemAnswer = { fields?: unknown }
type PullRequestAnswer = {
  title?: unknown
  repository?: { name?: unknown; project?: { name?: unknown } | null } | null
}

const NOTHING: ArcoAdoTerminalReferenceTarget = { url: null, label: null }
const cache = new Map<string, { target: Promise<ArcoAdoTerminalReferenceTarget>; until: number }>()

export function parseAdoTerminalReference(value: unknown): ArcoAdoTerminalReference | null {
  if (!isJsonRecord(value)) {
    return null
  }
  const { kind, id } = value
  if (kind !== 'workItem' && kind !== 'pullRequest') {
    return null
  }
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? { kind, id } : null
}

/** The board's ADO defaults, else the org most of its tasks link to. */
export function boardAdoOrg(meta: BoardMeta, todos: readonly TodoItem[]): string | null {
  const configured = meta.adoDefaults?.org?.trim()
  if (configured) {
    return configured
  }
  const counts = new Map<string, number>()
  let best: string | null = null
  for (const todo of todos) {
    const org = todo.adoRef?.org?.trim()
    if (!org) {
      continue
    }
    const count = (counts.get(org) ?? 0) + 1
    counts.set(org, count)
    if (best === null || count > (counts.get(best) ?? 0)) {
      best = org
    }
  }
  return best
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function shortTitle(title: string): string {
  return title.length > MAX_TITLE_LENGTH ? `${title.slice(0, MAX_TITLE_LENGTH - 1)}…` : title
}

async function readWorkItem(base: string, id: number): Promise<Read> {
  const answer = await requestAzureDevOpsJsonAtBase<WorkItemAnswer>(
    base,
    `/_apis/wit/workitems/${id}`,
    { searchParams: { fields: FIELDS }, allowNotFound: true },
    true
  )
  if (!answer) {
    return { target: NOTHING, final: false }
  }
  const fields = isJsonRecord(answer.fields) ? answer.fields : {}
  const project = text(fields['System.TeamProject'])
  const type = text(fields['System.WorkItemType'])
  const title = text(fields['System.Title'])
  if (!project) {
    throw new Error('work item without a project')
  }
  return {
    target: {
      url: `${base}/${segment(project)}/_workitems/edit/${id}`,
      label: type && title ? `${type} #${id} · ${shortTitle(title)}` : null
    },
    final: true
  }
}

async function readPullRequest(base: string, id: number): Promise<Read> {
  const answer = await requestAzureDevOpsJsonAtBase<PullRequestAnswer>(
    base,
    `/_apis/git/pullrequests/${id}`,
    { allowNotFound: true },
    true
  )
  const repository = text(answer?.repository?.name)
  const project = text(answer?.repository?.project?.name)
  if (!repository || !project) {
    return { target: NOTHING, final: false }
  }
  const title = text(answer?.title)
  return {
    target: {
      url: `${base}/${segment(project)}/_git/${segment(repository)}/pullrequest/${id}`,
      label: `PR !${id} (${repository})${title ? ` · ${shortTitle(title)}` : ''}`
    },
    final: true
  }
}

async function readTarget(ref: ArcoAdoTerminalReference, org: string): Promise<Read> {
  await loadSecretsFileAzureDevOpsPat()
  const config = getAzureDevOpsAuthConfig()
  const base = config.apiBaseUrl
    ? normalizeAzureDevOpsApiBaseUrl(config.apiBaseUrl)
    : `https://dev.azure.com/${segment(org)}`
  // Azure DevOps redirects the org-level work item page to its project; a PR page needs its repository.
  const unread: Read = {
    target:
      ref.kind === 'workItem' ? { url: `${base}/_workitems/edit/${ref.id}`, label: null } : NOTHING,
    final: false
  }
  if (!azureDevOpsTokenConfigured(config)) {
    return unread
  }
  try {
    return ref.kind === 'workItem'
      ? await readWorkItem(base, ref.id)
      : await readPullRequest(base, ref.id)
  } catch {
    return unread
  }
}

export function resolveAdoTerminalReference(
  ref: ArcoAdoTerminalReference,
  org: string
): Promise<ArcoAdoTerminalReferenceTarget> {
  const key = `${org}|${ref.kind}|${ref.id}`
  const cached = cache.get(key)
  if (cached && cached.until > Date.now()) {
    return cached.target
  }
  const entry = {
    until: Number.POSITIVE_INFINITY,
    target: readTarget(ref, org)
      .catch((): Read => ({ target: NOTHING, final: false }))
      .then((read) => {
        entry.until = read.final ? Number.POSITIVE_INFINITY : Date.now() + RETRY_AFTER_MS
        return read.target
      })
  }
  cache.set(key, entry)
  return entry.target
}
