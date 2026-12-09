// `#25464` and `!12639` in a pane open the Azure DevOps item through the pane's http-link routing.
import type { ILink, ILinkProvider, Terminal } from '@xterm/xterm'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import {
  buildHttpLinkActions,
  openRoutedHttpLink
} from '@/lib/browser/navigation/http-link-destinations'
import type {
  ArcoAdoTerminalReference,
  ArcoAdoTerminalReferenceTarget
} from '../../../../../../shared/arco-board/arco-board-ipc-types'
import {
  extractTerminalAdoReferenceLinks,
  lineMayHoldAdoReference
} from '../../../../../../shared/terminal/links/terminal-ado-reference-links'
import {
  buildWrappedLogicalLine,
  rangeForParsedFileLink
} from '../../../../../../shared/terminal/links/wrapped-terminal-link-ranges'
import {
  isTerminalLinkDirectActivation,
  isTerminalOwnedLinkGesture
} from '../gestures/terminal-link-activation'
import { handleTerminalHttpLink } from '../http/terminal-url-link-hit-testing'
import { requestTerminalLinkAction } from '../terminal-link-action-request'

type HttpLinkDeps = Parameters<typeof handleTerminalHttpLink>[2]

type TerminalAdoReferenceLinkDeps = {
  getTerminal: () => Terminal | null
  linkTooltip: HTMLElement
  getOpenLinkHint: () => string
  /** The pane's routing for a web link, as its http links get it. */
  getHttpLinkDeps: (url: string) => HttpLinkDeps
  /** False where `#N` names something else (a GitHub repo's own issues and PRs). */
  allowsWorkItems: () => boolean
}

// Matches main: an unread or missing item is asked again after this long.
const RETRY_AFTER_MS = 60_000
const NOTHING: ArcoAdoTerminalReferenceTarget = { url: null, label: null }
const ADO_ORIGIN = 'https://dev.azure.com/'

const answers = new Map<string, { target: ArcoAdoTerminalReferenceTarget; at: number }>()
const inFlight = new Map<string, Promise<ArcoAdoTerminalReferenceTarget>>()

const referenceKey = (ref: ArcoAdoTerminalReference): string => `${ref.kind}:${ref.id}`

function knownTarget(ref: ArcoAdoTerminalReference): ArcoAdoTerminalReferenceTarget | null {
  const answer = answers.get(referenceKey(ref))
  return answer && (answer.target.label || Date.now() - answer.at < RETRY_AFTER_MS)
    ? answer.target
    : null
}

function resolveTarget(ref: ArcoAdoTerminalReference): Promise<ArcoAdoTerminalReferenceTarget> {
  const known = knownTarget(ref)
  if (known) {
    return Promise.resolve(known)
  }
  const key = referenceKey(ref)
  let request = inFlight.get(key)
  if (!request) {
    const api = window.api.arcoBoard
    request = (api ? api.resolveAdoReference(ref) : Promise.resolve(NOTHING))
      .catch(() => NOTHING)
      .then((target) => {
        answers.set(key, { target, at: Date.now() })
        inFlight.delete(key)
        return target
      })
    inFlight.set(key, request)
  }
  return request
}

function showNotFound(text: string): void {
  toast.error(
    translate('arcoBoard.adoReferenceNotFound', "Couldn't find {{reference}} in Azure DevOps", {
      reference: text
    })
  )
}

function activateReference(
  ref: ArcoAdoTerminalReference,
  text: string,
  event: MouseEvent | undefined,
  deps: TerminalAdoReferenceLinkDeps
): boolean {
  if (!isTerminalOwnedLinkGesture(event)) {
    return false
  }
  const known = knownTarget(ref)
  if (known?.url) {
    return handleTerminalHttpLink(known.url, event, deps.getHttpLinkDeps(known.url))
  }
  if (isTerminalLinkDirectActivation(event)) {
    event?.preventDefault()
    void resolveTarget(ref).then((target) => {
      if (!target.url) {
        showNotFound(text)
        return
      }
      handleTerminalHttpLink(target.url, event, deps.getHttpLinkDeps(target.url))
    })
    return true
  }
  // Why: the action menu must open inside this click; the item's page is read behind it.
  const pending = resolveTarget(ref)
  const routing = deps.getHttpLinkDeps(ADO_ORIGIN)
  return requestTerminalLinkAction(event, routing.linkActionContext, {
    destination: text,
    kind: 'url',
    ...buildHttpLinkActions(routing.actionDestinations, async (destination) => {
      const target = await pending
      if (!target.url) {
        showNotFound(text)
        return
      }
      openRoutedHttpLink(target.url, {
        ...deps.getHttpLinkDeps(target.url),
        modifierHeld: false,
        forceDestination: destination
      })
    })
  })
}

export function createTerminalAdoReferenceLinkProvider(
  deps: TerminalAdoReferenceLinkDeps
): ILinkProvider {
  let hoverToken = 0
  const showTooltip = (label: string, hint: string): void => {
    deps.linkTooltip.textContent = `${label} (${hint})`
    deps.linkTooltip.style.display = ''
  }
  return {
    provideLinks: (bufferLineNumber, callback) => {
      const terminal = deps.getTerminal()
      const logicalLine = terminal
        ? buildWrappedLogicalLine(terminal.buffer.active, bufferLineNumber)
        : null
      if (!terminal || !logicalLine || !lineMayHoldAdoReference(logicalLine.text)) {
        callback(undefined)
        return
      }
      const allowsWorkItems = deps.allowsWorkItems()
      const links = extractTerminalAdoReferenceLinks(logicalLine.text).flatMap(
        (parsed): ILink[] => {
          const range = rangeForParsedFileLink(logicalLine, parsed.startIndex, parsed.endIndex)
          if (!range || (parsed.kind === 'workItem' && !allowsWorkItems)) {
            return []
          }
          const ref: ArcoAdoTerminalReference = { kind: parsed.kind, id: parsed.id }
          return [
            {
              range,
              text: parsed.text,
              activate: (event) => {
                if (activateReference(ref, parsed.text, event, deps)) {
                  terminal.clearSelection()
                }
              },
              hover: () => {
                hoverToken += 1
                const token = hoverToken
                const hint = deps.getOpenLinkHint()
                showTooltip(knownTarget(ref)?.label ?? parsed.text, hint)
                void resolveTarget(ref).then((target) => {
                  if (token === hoverToken && target.label) {
                    showTooltip(target.label, hint)
                  }
                })
              },
              leave: () => {
                hoverToken += 1
                deps.linkTooltip.style.display = 'none'
              }
            }
          ]
        }
      )
      callback(links.length > 0 ? links : undefined)
    }
  }
}
