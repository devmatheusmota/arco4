// `orca worktree create --todo <ref>`: the new front opens already tied to an Arco board task.
import { formatTodoReceipt, type PrintableTodo } from '../../shared/arco-board/todo-cli-format'
import { isJsonRecord } from '../../shared/arco-board/json-record'
import { getOptionalStringFlag } from '../arguments/flags'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import { postBoardRoute } from './todo-command'

function refuseRemote(client: RuntimeClient): void {
  if (client.isRemote) {
    throw new RuntimeClientError(
      'invalid_argument',
      '--todo liga a frente ao quadro do Arco desta máquina; tire --todo para criar num host remoto.'
    )
  }
}

export type TodoFrontLink = (
  front: { worktreeId: string; paneKey?: string },
  agent?: string
) => Promise<void>

/**
 * `--todo`: checks the task before the create, and hands back what ties it to the front the create
 * made. Without the flag, a link that does nothing.
 */
export async function prepareTodoFrontLink(
  client: RuntimeClient,
  flags: Map<string, string | boolean>,
  json: boolean
): Promise<TodoFrontLink> {
  const ref = getOptionalStringFlag(flags, 'todo')
  if (!ref) {
    return async () => {}
  }
  await assertTodoFreeForFront(client, ref)
  return (front, agent) => linkTodoToCreatedFront({ client, ref, ...front, agent, json })
}

/** Before anything is created, so a task another open front holds leaves no orphan front. */
async function assertTodoFreeForFront(client: RuntimeClient, ref: string): Promise<void> {
  refuseRemote(client)
  try {
    await postBoardRoute(client, 'todo/link', { ref, check: true })
  } catch (error) {
    throw new RuntimeClientError(
      'invalid_argument',
      error instanceof Error ? error.message : String(error)
    )
  }
}

/** The front exists by now: a refusal here is reported, never a reason to undo the create. */
async function linkTodoToCreatedFront(args: {
  client: RuntimeClient
  ref: string
  worktreeId: string
  paneKey?: string
  agent?: string
  json: boolean
}): Promise<void> {
  const { client, ref, worktreeId, paneKey, agent, json } = args
  try {
    const answer = await postBoardRoute(client, 'todo/link', {
      ref,
      worktreeId,
      force: true,
      ...(paneKey ? { paneKey } : {}),
      ...(agent ? { agent } : {})
    })
    const todo: PrintableTodo | null =
      isJsonRecord(answer.data) && isJsonRecord(answer.data.todo) ? answer.data.todo : null
    // stderr keeps --json output parseable.
    const receipt = formatTodoReceipt('ligada', todo)
    if (json) {
      process.stderr.write(receipt)
    } else {
      process.stdout.write(receipt)
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    process.stderr.write(
      `aviso: a frente abriu, mas a tarefa ${ref} nao ficou ligada a ela: ${reason}\n`
    )
    process.exitCode = 1
  }
}
