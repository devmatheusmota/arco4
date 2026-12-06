import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { ApprovalQueue } from './approval-queue'

let dir = ''
afterEach(() => rmSync(dir, { recursive: true, force: true }))

it('keeps a pending ask across a restart, and takes one answer for it, never a second', async () => {
  dir = mkdtempSync(join(tmpdir(), 'arco-approvals-'))
  const queue = await ApprovalQueue.open(dir)
  const asked = queue.ask({
    front: { worktreeId: 'repo::/abs/soa-a', paneKey: 'tab1:leaf1' },
    taskId: null,
    taskTitle: null,
    action: 'mensagem no Teams',
    destination: 'Lucca',
    text: 'Subi o PR !12611, pode revisar?',
    copyable: false,
    html: null
  })
  await queue.flush()

  const reopened = await ApprovalQueue.open(dir)
  expect(reopened.pending).toEqual([asked])
  // Asked without --copy (a merge, a comment): "copy" is no answer to it.
  expect(reopened.answer({ id: asked.id, decision: 'copy' })).toBeNull()
  const edited = reopened.answer({
    id: asked.id.slice(0, 8),
    decision: 'edit',
    text: 'Pode revisar o !12611?'
  })
  expect(edited).toMatchObject({ status: 'edited', answerText: 'Pode revisar o !12611?' })
  expect(reopened.answer({ id: asked.id, decision: 'approve' })).toBeNull()
  expect(reopened.withdraw(asked.id)).toBeNull()
  await reopened.flush()

  const again = await ApprovalQueue.open(dir)
  expect(again.pending).toEqual([])
  expect(again.find(asked.id)).toMatchObject({ status: 'edited', text: asked.text })
})
