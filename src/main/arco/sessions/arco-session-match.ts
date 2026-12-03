// Which pane a reference names (pa-3576, 3576, a paneKey or its prefix, `current`), and which front a
// `group`/`target` names. The refusals are Arco 3's, word for word: skills read them.
import { isExplicitPaneRef, normalizePaneRef } from '../panes/arco-pane-ref'
import { isWithin } from './arco-session-view'
import type { ArcoFront, ArcoPane, ArcoView } from './arco-session-types'

export type ArcoCallerScope = { sessionId: string | null; cwd: string | null }

export type PaneMatch = { pane: ArcoPane } | { orphanId: string } | { error: string }

export const NO_SESSION_HERE =
  'Sem sessão do Arco neste terminal: rode o comando dentro de uma sessão, ou passe --session <id>.'

export function describePane(pane: ArcoPane): string {
  const name = pane.row.name.trim()
  return name ? `${pane.row.ref} ${name}` : pane.row.ref
}

function isCurrentWord(value: string): boolean {
  const lower = value.toLowerCase()
  return lower === 'current' || lower === 'atual'
}

export function matchPane(view: ArcoView, wanted: string, scope: ArcoCallerScope): PaneMatch {
  const target = wanted.trim()
  const panes = view.panes
  if (target && !isCurrentWord(target)) {
    const ref = normalizePaneRef(target)
    const byRef = ref ? panes.find((pane) => pane.row.ref === ref) : undefined
    if (byRef) {
      return { pane: byRef }
    }
    const exact = panes.find((pane) => pane.row.id === target)
    if (exact) {
      return { pane: exact }
    }
    const byPrefix = panes.filter((pane) => pane.row.id.startsWith(target))
    if (byPrefix.length === 1) {
      return { pane: byPrefix[0]! }
    }
    if (byPrefix.length > 1) {
      const listed = byPrefix.slice(0, 3).map(describePane).join('; ')
      return { error: `"${target}" corresponde a ${byPrefix.length} sessões: ${listed}…` }
    }
    return {
      error: ref
        ? `Nenhuma sessão do Arco com a referência ${ref}.`
        : `Nenhuma sessão do Arco com o id "${target}".`
    }
  }
  const declared = scope.sessionId?.trim()
  if (declared) {
    const pane = panes.find((item) => item.row.id === declared)
    return pane ? { pane } : { orphanId: declared }
  }
  return matchByDirectory(panes, scope.cwd?.trim() ?? '')
}

function matchByDirectory(panes: readonly ArcoPane[], cwd: string): PaneMatch {
  if (!cwd) {
    return { error: NO_SESSION_HERE }
  }
  const matches = panes
    .map((pane) => ({ pane, depth: isWithin(cwd, pane.row.cwd) ? pane.row.cwd.length : -1 }))
    .filter((match) => match.depth >= 0)
  if (matches.length === 0) {
    return { error: NO_SESSION_HERE }
  }
  const deepest = Math.max(...matches.map((match) => match.depth))
  const finalists = matches.filter((match) => match.depth === deepest)
  if (finalists.length > 1) {
    const listed = finalists
      .slice(0, 3)
      .map((match) => describePane(match.pane))
      .join('; ')
    return {
      error: `${finalists.length} sessões dividem este diretório: ${listed}. Passe --session <id> para dizer qual.`
    }
  }
  return { pane: finalists[0]!.pane }
}

/** The caller's own pane, when it has one. */
export function callerPane(view: ArcoView, scope: ArcoCallerScope): ArcoPane | null {
  if (!scope.sessionId) {
    return null
  }
  return view.panes.find((pane) => pane.row.id === scope.sessionId) ?? null
}

export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
}

export type FrontMatch = { front: ArcoFront } | { error: string } | { none: true }

/**
 * The front a `group_close` target names: whole matches first (id, name, a pane's id or pa-N), then
 * partial ones (id prefix, a piece of the name, bare digits as a pane, a pane id prefix).
 */
export function matchFront(view: ArcoView, wanted: string, scope: ArcoCallerScope): FrontMatch {
  const target = wanted.trim()
  if (!target) {
    return { error: 'Informe a frente que quer fechar: nome, id ou uma sessão dela.' }
  }
  if (isCurrentWord(target)) {
    const pane = callerPane(view, scope)
    return pane
      ? { front: pane.front }
      : {
          error: `A sessão ${String(scope.sessionId ?? '').slice(0, 8)} não está em nenhuma frente de trabalho.`
        }
  }
  const lowered = normalizeName(target)
  const ref = normalizePaneRef(target)
  const whole = uniqueFronts([
    ...view.fronts.filter((front) => front.id === target || normalizeName(front.name) === lowered),
    ...view.panes
      .filter(
        (pane) => pane.row.id === target || (isExplicitPaneRef(target) && pane.row.ref === ref)
      )
      .map((pane) => pane.front)
  ])
  const partial = whole.length
    ? whole
    : uniqueFronts([
        ...view.fronts.filter(
          (front) =>
            (target.length >= 3 && front.id.startsWith(target)) ||
            normalizeName(front.name).includes(lowered)
        ),
        ...view.panes
          .filter(
            (pane) =>
              (!isExplicitPaneRef(target) && ref !== null && pane.row.ref === ref) ||
              (target.length >= 3 && pane.row.id.startsWith(target))
          )
          .map((pane) => pane.front)
      ])
  if (partial.length === 1) {
    return { front: partial[0]! }
  }
  if (partial.length > 1) {
    return { error: ambiguousFronts(view, target, partial) }
  }
  return { none: true }
}

function uniqueFronts(fronts: ArcoFront[]): ArcoFront[] {
  return [...new Map(fronts.map((front) => [front.id, front])).values()]
}

function ambiguousFronts(view: ArcoView, target: string, fronts: ArcoFront[]): string {
  const described = fronts.slice(0, 5).map((front) => {
    const count = view.panes.filter((pane) => pane.front.id === front.id).length
    return `${front.id.slice(0, 8)} "${front.name}" (${front.project ?? 'sem projeto'}, ${count} pane(s))`
  })
  const more = fronts.length > 5 ? `; e mais ${fronts.length - 5}` : ''
  return `"${target}" corresponde a ${fronts.length} frentes: ${described.join('; ')}${more}. Passe o id, ou um trecho do nome que só uma delas tenha.`
}
