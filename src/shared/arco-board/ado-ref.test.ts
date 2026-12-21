import { expect, it } from 'vitest'
import { mergeAdoRef, parseAdoRef } from './ado-ref'
import type { TodoAdoRef } from './task-types'

const CARD = 'https://dev.azure.com/org/Plataforma%20EMR/_workitems/edit/26987'
const PR_ONE = 'https://dev.azure.com/org/SOA/_git/SOA/pullrequest/13057'
const PR_TWO = 'https://dev.azure.com/org/SOA/_git/SOA/pullrequest/13059'

it.each([[[PR_ONE, PR_TWO, CARD]], [[PR_ONE, CARD, PR_TWO]], [[CARD, PR_ONE, PR_TWO]]])(
  'keeps each PR in its own project whatever order the links come in',
  (links) => {
    const ref = links.reduce<TodoAdoRef | undefined>(
      (base, link) => mergeAdoRef(base, parseAdoRef(link)!),
      undefined
    )
    expect(ref).toEqual({
      org: 'org',
      project: 'Plataforma EMR',
      workItemId: 26987,
      prs: [
        { id: 13057, repository: 'SOA', project: 'SOA' },
        { id: 13059, repository: 'SOA', project: 'SOA' }
      ]
    })
  }
)
