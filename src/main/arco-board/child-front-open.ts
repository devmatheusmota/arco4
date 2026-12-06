// `orca front child`: from a front with a task, a child task tied to it and a front of its own,
// recorded as a child of the asking worktree, started with the preset's skill and brief.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  childFrontPrompt,
  parseFrontPresets,
  planChildFront,
  type ChildFrontParams,
  type FrontPreset
} from '../../shared/arco-board/child-front'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { openFrontFromTask } from './arco-board-open-front'
import { readyArcoBoard, runBoardRoute, type BoardCaller } from './board-route-runner'
import { orcaRuntimeCall, type OrcaRuntimeCall } from './orca-runtime-call'

export const FRONT_PRESETS_FILE = 'front-presets.json'

export type ChildFrontResult =
  | { ok: true; message: string; data: { todoId: string; worktreeId: string; paneKey: string } }
  | { ok: false; message: string }

export async function readFrontPresets(boardDir: string): Promise<FrontPreset[]> {
  try {
    return parseFrontPresets(JSON.parse(await readFile(join(boardDir, FRONT_PRESETS_FILE), 'utf8')))
  } catch {
    return []
  }
}

const refuse = (message: string): ChildFrontResult => ({ ok: false, message })

function todoOf(answer: { ok: boolean; data?: unknown }): Record<string, unknown> | null {
  const todo = answer.ok && isJsonRecord(answer.data) ? answer.data.todo : null
  return isJsonRecord(todo) ? todo : null
}

export async function openChildFront(
  params: ChildFrontParams,
  caller: BoardCaller,
  call: OrcaRuntimeCall = orcaRuntimeCall
): Promise<ChildFrontResult> {
  const board = await readyArcoBoard()
  const plan = planChildFront(params, await readFrontPresets(board.dir))
  if ('error' in plan) {
    return refuse(`orca front child: ${plan.error}`)
  }
  const worktreeId = caller.worktreeId?.trim()
  const mother = worktreeId
    ? todoOf(await runBoardRoute('todo/current', {}, caller, { call }))
    : null
  if (!worktreeId || !mother || typeof mother.id !== 'string') {
    return refuse(
      'orca front child: rode dentro de uma frente que tenha tarefa (orca todo current); a filha fica ligada a ela.'
    )
  }
  const motherProject = typeof mother.projectId === 'string' ? mother.projectId : undefined
  const created = todoOf(
    await runBoardRoute(
      'todo',
      {
        title: plan.title,
        parentId: mother.id,
        ...(plan.project || motherProject ? { project: plan.project ?? motherProject } : {}),
        ...(plan.kind ? { kind: plan.kind } : {}),
        ...(plan.brief ? { notes: plan.brief } : {})
      },
      {},
      { source: 'cli', call }
    )
  )
  if (!created || typeof created.id !== 'string') {
    return refuse('orca front child: a tarefa filha não foi criada (confira o projeto e o tipo).')
  }
  const motherHandle = caller.paneKey
    ? ((
        await call<{ terminal?: { handle?: string } }>('terminal.resolvePane', {
          paneKey: caller.paneKey,
          worktreeId
        }).catch(() => null)
      )?.terminal?.handle ?? null)
    : null
  const opened = await openFrontFromTask(
    board,
    {
      todoId: created.id,
      agent: plan.agent,
      worktree: 'new',
      parentWorktreeId: worktreeId,
      prompt: childFrontPrompt({
        skill: plan.skill,
        brief: plan.brief,
        mother: { id: mother.id, title: String(mother.title ?? '') },
        motherHandle,
        childId: created.id
      })
    },
    call
  )
  if (!opened.ok) {
    return refuse(
      `A tarefa filha ${created.id.slice(0, 8)} foi criada, mas a frente não abriu: ${opened.message}`
    )
  }
  return {
    ok: true,
    message: `frente filha aberta: tarefa ${created.id.slice(0, 8)} "${plan.title}", filha de ${mother.id.slice(0, 8)}`,
    data: { todoId: created.id, worktreeId: opened.worktreeId, paneKey: opened.paneKey }
  }
}
