// `orca front close [<frente>] [--force]`: the front that runs it closes itself; from another pane,
// the front named. The app answers first and closes right after, so this prints before it goes.
import { getOptionalStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { boardCaller } from './todo-command'

type FrontCloseAnswer =
  | { ok: true; message: string; data: { kind: string; front: string; path: string } }
  | { ok: false; message: string }

export const FRONT_HANDLERS: Record<string, CommandHandler> = {
  'front close': async ({ flags, client, json }) => {
    if (client.isRemote) {
      throw new RuntimeClientError(
        'invalid_argument',
        'orca front close fecha frentes do Arco desta máquina; rode sem host remoto.'
      )
    }
    const front = getOptionalStringFlag(flags, 'front')
    const response = await client.call<FrontCloseAnswer>('board.closeFront', {
      ...(front ? { front } : {}),
      force: flags.get('force') === true,
      caller: boardCaller()
    })
    const answer = response.result
    if (!answer.ok) {
      throw new RuntimeClientError('invalid_argument', answer.message)
    }
    printResult({ ...response, result: answer }, json, (value) => value.message)
  }
}
