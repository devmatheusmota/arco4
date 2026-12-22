import { describe, expect, it } from 'vitest'
import { adoWorkItemFromResponse, parseAdoWorkItemRef } from './ado-work-item-read'

describe('parseAdoWorkItemRef', () => {
  it('accepts an org, a project and a positive integer id', () => {
    expect(parseAdoWorkItemRef({ org: 'acme', project: 'Plataforma', id: 25751 })).toEqual({
      org: 'acme',
      project: 'Plataforma',
      id: 25751
    })
  })

  it('refuses what the renderer should never send', () => {
    for (const bad of [
      null,
      { org: '', project: 'Plataforma', id: 1 },
      { org: 'acme', project: 'Plataforma', id: 0 },
      { org: 'acme', project: 'Plataforma', id: 1.5 },
      { org: 'acme', project: 'Plataforma', id: '1' },
      { org: 'acme', project: 'x'.repeat(257), id: 1 }
    ]) {
      expect(parseAdoWorkItemRef(bad)).toBeNull()
    }
  })
})

describe('adoWorkItemFromResponse', () => {
  it('reads type, title and state from the fields Azure DevOps returns', () => {
    const response = {
      fields: {
        'System.WorkItemType': 'Product Backlog Item',
        'System.Title': 'Filtro por turma',
        'System.State': 'Committed'
      }
    }
    expect(adoWorkItemFromResponse(25751, response)).toEqual({
      id: 25751,
      type: 'Product Backlog Item',
      title: 'Filtro por turma',
      state: 'Committed'
    })
  })

  it('is null for a failed read or a reply without the fields', () => {
    expect(adoWorkItemFromResponse(1, null)).toBeNull()
    expect(adoWorkItemFromResponse(1, { fields: { 'System.Title': 'x' } })).toBeNull()
  })
})
