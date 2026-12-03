import type { TodoAdoRef } from '../../../../shared/arco-board/task-types'

export type ArcoAdoLink = { key: string; label: string; url: string }

/** Work item and PR links in Arco 3's URL shapes; a PR without its repository has no link. */
export function arcoAdoLinks(ref: TodoAdoRef | undefined): ArcoAdoLink[] {
  if (!ref) {
    return []
  }
  const org = encodeURIComponent(ref.org)
  const links: ArcoAdoLink[] = []
  if (ref.workItemId > 0) {
    links.push({
      key: `wi:${ref.workItemId}`,
      label: `#${ref.workItemId}`,
      url: `https://dev.azure.com/${org}/${encodeURIComponent(ref.project)}/_workitems/edit/${ref.workItemId}`
    })
  }
  for (const pr of ref.prs ?? []) {
    if (!pr.repository) {
      continue
    }
    const project = encodeURIComponent(pr.project ?? ref.project)
    links.push({
      key: `pr:${pr.id}`,
      label: `!${pr.id} ${pr.repository}`,
      url: `https://dev.azure.com/${org}/${project}/_git/${encodeURIComponent(pr.repository)}/pullrequest/${pr.id}`
    })
  }
  return links
}
