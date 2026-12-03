// A board task's Azure DevOps work item, read with the token Orca already uses for PRs.
import {
  azureDevOpsTokenConfigured,
  getAzureDevOpsAuthConfig,
  normalizeAzureDevOpsApiBaseUrl,
  requestAzureDevOpsJsonAtBase
} from '../azure-devops/azure-devops-api-request'
import { loadSecretsFileAzureDevOpsPat } from '../azure-devops/azure-devops-secrets-file-pat'
import type {
  ArcoAdoWorkItem,
  ArcoAdoWorkItemRef
} from '../../shared/arco-board/arco-board-ipc-types'
import { isJsonRecord } from '../../shared/arco-board/json-record'

const FIELDS = 'System.WorkItemType,System.Title,System.State'
const MAX_NAME_LENGTH = 256

type WorkItemResponse = { fields?: unknown }

function name(value: unknown): string | null {
  return typeof value === 'string' && value.trim() && value.length <= MAX_NAME_LENGTH
    ? value.trim()
    : null
}

/** The renderer's request, or null; org and project only ever become encoded path segments. */
export function parseAdoWorkItemRef(value: unknown): ArcoAdoWorkItemRef | null {
  if (!isJsonRecord(value)) {
    return null
  }
  const org = name(value.org)
  const project = name(value.project)
  const { id } = value
  if (!org || !project || typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) {
    return null
  }
  return { org, project, id }
}

export function adoWorkItemFromResponse(
  id: number,
  response: WorkItemResponse | null
): ArcoAdoWorkItem | null {
  const fields = response?.fields
  if (!isJsonRecord(fields)) {
    return null
  }
  const type = fields['System.WorkItemType']
  const title = fields['System.Title']
  const state = fields['System.State']
  if (typeof type !== 'string' || typeof title !== 'string' || typeof state !== 'string') {
    return null
  }
  return { id, type, title, state }
}

/** Null without a token: an anonymous read only gets Azure DevOps' sign-in page. */
export async function readAdoWorkItem(ref: ArcoAdoWorkItemRef): Promise<ArcoAdoWorkItem | null> {
  await loadSecretsFileAzureDevOpsPat()
  const config = getAzureDevOpsAuthConfig()
  if (!azureDevOpsTokenConfigured(config)) {
    return null
  }
  const base = config.apiBaseUrl
    ? normalizeAzureDevOpsApiBaseUrl(config.apiBaseUrl)
    : `https://dev.azure.com/${encodeURIComponent(ref.org)}`
  const response = await requestAzureDevOpsJsonAtBase<WorkItemResponse>(
    base,
    `/${encodeURIComponent(ref.project)}/_apis/wit/workitems/${ref.id}`,
    { searchParams: { fields: FIELDS } }
  )
  return adoWorkItemFromResponse(ref.id, response)
}
