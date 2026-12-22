import type { PaneLinkContext } from '../terminal-pane-pane-links'
import { createTerminalAdoReferenceLinkProvider } from './terminal-ado-reference-links'
import { isGitHubWorkspace } from './terminal-github-workspace'

/** Arco 4's board resolves #id/!id in its Azure DevOps org; they live and die with the pane's handle links. */
export function registerPaneAdoReferenceLinks(context: PaneLinkContext): void {
  // The web client has no board.
  if (!window.api.arcoBoard) {
    return
  }
  const { pane, managerRef, linkDeps } = context
  const adoLinks = pane.terminal.registerLinkProvider(
    createTerminalAdoReferenceLinkProvider({
      getTerminal: () =>
        managerRef.current?.getPanes().find((candidate) => candidate.id === pane.id)?.terminal ??
        null,
      linkTooltip: pane.linkTooltip,
      getOpenLinkHint: () => context.getUrlOpenLinkHint(pane.id),
      getHttpLinkDeps: (url) => ({
        worktreeId: linkDeps.worktreeId,
        sourceTabId: linkDeps.sourceTabId,
        sourceOwner: context.getHttpLinkSourceOwnerForPane(pane.id),
        requestOpenLinksInAppPreference: context.requestOpenLinksInAppPreference,
        linkActionContext: context.getLinkActionContext(pane.id),
        actionDestinations: context.getHttpLinkActionDestinations(pane.id, url)
      }),
      allowsWorkItems: () => !isGitHubWorkspace(linkDeps.worktreeId)
    })
  )
  const disposables = context.refs.terminalHandleLinkDisposablesRef.current
  const handleLinks = disposables.get(pane.id)
  disposables.set(pane.id, {
    dispose: () => {
      handleLinks?.dispose()
      adoLinks.dispose()
    }
  })
}
