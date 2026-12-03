import { expect, it } from 'vitest'
import { worktreeWorkspaceKey } from '../../../shared/workspace/identity/workspace-scope'
import { callerParentWorkspace } from './arco-session-open'

const CALLER = '11111111-1111-4111-8111-111111111111:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER = '22222222-2222-4222-8222-222222222222:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const pane = (id: string, worktreeId: string) => ({ row: { id }, terminal: { worktreeId } })

it("names the asking pane's workspace as the new worktree's parent", () => {
  const panes = [pane(OTHER, 'repo2::/w/ega'), pane(CALLER, 'repo1::/w/soa')]
  expect(callerParentWorkspace(panes, CALLER)).toBe(worktreeWorkspaceKey('repo1::/w/soa'))
})

it('keeps a workspace key the pane already carries', () => {
  const key = worktreeWorkspaceKey('repo1::/w/soa')
  expect(callerParentWorkspace([pane(CALLER, key)], CALLER)).toBe(key)
})

it('has no parent for a caller outside Arco 4 or a pane it does not list', () => {
  const panes = [pane(OTHER, 'repo2::/w/ega')]
  expect(callerParentWorkspace(panes, null)).toBeNull()
  expect(callerParentWorkspace(panes, CALLER)).toBeNull()
})
