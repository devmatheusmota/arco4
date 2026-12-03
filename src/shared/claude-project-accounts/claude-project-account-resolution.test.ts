import { describe, expect, it } from 'vitest'
import { resolveClaudeProjectBinding } from './claude-project-account-resolution'

describe('resolveClaudeProjectBinding', () => {
  const bindings = {
    '/home/u/emr/EGA': 'work',
    '/home/u/emr/SOA/': 'work',
    '/home/u/emr/SOA/tools': null
  }

  it('picks the most specific bound project containing a terminal path, on whole segments', () => {
    // A sibling whose name extends a bound one is not inside it.
    expect(resolveClaudeProjectBinding(bindings, ['/home/u/emr/EGA2.0'])).toBeNull()
    expect(resolveClaudeProjectBinding(bindings, ['/home/u/emr/EGA/src'])?.accountId).toBe('work')
    // A worktree outside its repo follows the repo root.
    expect(
      resolveClaudeProjectBinding(bindings, ['/home/u/emr/SOA', '/home/u/.worktrees/soa-fix', null])
        ?.accountId
    ).toBe('work')
    // An explicit default under a bound parent wins over the parent.
    expect(resolveClaudeProjectBinding(bindings, ['/home/u/emr/SOA/tools/x'])).toEqual({
      projectPath: '/home/u/emr/SOA/tools',
      accountId: null
    })
    expect(resolveClaudeProjectBinding(bindings, [undefined, ''])).toBeNull()
  })
})
