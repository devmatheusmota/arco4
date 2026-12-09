import { expect, it } from 'vitest'
import { extractTerminalAdoReferenceLinks } from './terminal-ado-reference-links'

const found = (line: string): string[] =>
  extractTerminalAdoReferenceLinks(line).map(
    (link) => `${link.kind}:${link.id}@${link.startIndex}-${link.endIndex}`
  )

it('finds work items and pull requests between punctuation', () => {
  expect(found('#25464 fixed by !12639, see (#1234) and `!9876543`.')).toEqual([
    'workItem:25464@0-6',
    'pullRequest:12639@16-22',
    'workItem:1234@29-34',
    'pullRequest:9876543@41-49'
  ])
})

it.each([
  '&#12345;',
  'https://x.dev/page#12345',
  'https://x.dev/#12345',
  'PBI#25464',
  'term_#25464',
  '##25464',
  '!!12639',
  '#123',
  '#12345678',
  '#012345',
  '#25464abc',
  '#25464_x'
])('leaves %j alone', (line) => {
  expect(found(line)).toEqual([])
})
