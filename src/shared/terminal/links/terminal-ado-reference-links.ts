// `#25464` (an Azure DevOps work item) and `!12639` (a pull request) as agents and git print them.

export type TerminalAdoReferenceKind = 'workItem' | 'pullRequest'

export type TerminalAdoReferenceLink = {
  kind: TerminalAdoReferenceKind
  id: number
  text: string
  startIndex: number
  endIndex: number
}

const ADO_REFERENCE = /[#!]([1-9]\d{3,6})/g
// Why: `&#12345;`, `page#1234`, `/#1234` fragments, `term_` handles and `##1234` are not references.
const BLOCKED_BEFORE = /[\p{L}\p{N}_&/#!]/u
const BLOCKED_AFTER = /[\p{L}\p{N}_]/u

export function lineMayHoldAdoReference(lineText: string): boolean {
  return /[#!][1-9]/.test(lineText)
}

export function extractTerminalAdoReferenceLinks(lineText: string): TerminalAdoReferenceLink[] {
  const links: TerminalAdoReferenceLink[] = []
  for (const match of lineText.matchAll(ADO_REFERENCE)) {
    const startIndex = match.index
    const endIndex = startIndex + match[0].length
    if (
      BLOCKED_BEFORE.test(lineText[startIndex - 1] ?? '') ||
      BLOCKED_AFTER.test(lineText[endIndex] ?? '')
    ) {
      continue
    }
    links.push({
      kind: match[0][0] === '!' ? 'pullRequest' : 'workItem',
      id: Number(match[1]),
      text: match[0],
      startIndex,
      endIndex
    })
  }
  return links
}
