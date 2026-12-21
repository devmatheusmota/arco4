// Agents type `--ado` links by hand and file a PR under its card's project; Azure DevOps knows better.
import { parseAdoRef } from '../../shared/arco-board/ado-ref'
import { resolveAdoTerminalReference } from './ado-terminal-reference'
import type { AdoDefaults } from './todo-request-checks'

/** The link Azure DevOps gives for the typed PR or card; the input as typed when it cannot be read. */
export async function verifiedAdoRefInput(input: string, defaults: AdoDefaults): Promise<string> {
  const typed = parseAdoRef(input, defaults)
  if (!typed) {
    return input
  }
  const pr = typed.prs?.[0]
  const { url } = await resolveAdoTerminalReference(
    pr ? { kind: 'pullRequest', id: pr.id } : { kind: 'workItem', id: typed.workItemId },
    typed.org
  )
  return url && parseAdoRef(url) ? url : input
}
