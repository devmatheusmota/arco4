// A front's Azure DevOps PR with its reviewers and threads, read with the token Orca uses for PRs.
import {
  azureDevOpsTokenConfigured,
  getAzureDevOpsAuthConfig,
  normalizeAzureDevOpsApiBaseUrl,
  requestAzureDevOpsJsonAtBase
} from '../azure-devops/azure-devops-api-request'
import { loadSecretsFileAzureDevOpsPat } from '../azure-devops/azure-devops-secrets-file-pat'
import {
  mapAdoPullRequestReview,
  type ArcoAdoPullRequestRef,
  type ArcoAdoPullRequestReview
} from '../../shared/arco-board/ado-pull-request-review'
import { isJsonRecord } from '../../shared/arco-board/json-record'

const MAX_NAME_LENGTH = 256
const segment = encodeURIComponent

function name(value: unknown): string | null {
  return typeof value === 'string' && value.trim() && value.length <= MAX_NAME_LENGTH
    ? value.trim()
    : null
}

/** The renderer's request, or null; every name only ever becomes an encoded path segment. */
export function parseAdoPullRequestRef(value: unknown): ArcoAdoPullRequestRef | null {
  if (!isJsonRecord(value)) {
    return null
  }
  const org = name(value.org)
  const project = name(value.project)
  const repository = name(value.repository)
  const { id } = value
  if (!org || !project || !repository) {
    return null
  }
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
    ? { org, project, repository, id }
    : null
}

/** The org's API base, or null without a token: anonymous reads only get the sign-in page. */
async function apiBase(org: string): Promise<string | null> {
  await loadSecretsFileAzureDevOpsPat()
  const config = getAzureDevOpsAuthConfig()
  if (!azureDevOpsTokenConfigured(config)) {
    return null
  }
  return config.apiBaseUrl
    ? normalizeAzureDevOpsApiBaseUrl(config.apiBaseUrl)
    : `https://dev.azure.com/${segment(org)}`
}

export async function readAdoPullRequestReview(
  ref: ArcoAdoPullRequestRef
): Promise<ArcoAdoPullRequestReview | null> {
  const base = await apiBase(ref.org)
  if (!base) {
    return null
  }
  const root = `/${segment(ref.project)}/_apis/git/repositories/${segment(ref.repository)}/pullRequests/${ref.id}`
  const [pullRequest, threads] = await Promise.all([
    requestAzureDevOpsJsonAtBase<unknown>(base, root, { allowNotFound: true }),
    requestAzureDevOpsJsonAtBase<unknown>(base, `${root}/threads`, { allowNotFound: true })
  ])
  return mapAdoPullRequestReview(ref, pullRequest, threads)
}

const selfIds = new Map<string, Promise<string | null>>()

/** The token's own user, so the watch never tells a front about its own comments and votes. */
export function readAdoSelfId(org: string): Promise<string | null> {
  let read = selfIds.get(org)
  if (!read) {
    read = apiBase(org)
      .then((base) =>
        base
          ? requestAzureDevOpsJsonAtBase<{ authenticatedUser?: { id?: unknown } }>(
              base,
              '/_apis/connectionData'
            )
          : null
      )
      .then((answer) => name(answer?.authenticatedUser?.id))
      .catch(() => null)
      .then((id) => {
        if (!id) {
          selfIds.delete(org)
        }
        return id
      })
    selfIds.set(org, read)
  }
  return read
}
