// `automations watch-pr <Azure DevOps PR link>`: Azure DevOps sends Orca no events, so the Arco
// board's PR watch keeps the wait and tells the calling pane, with no bot.
import {
  getOptionalStringFlag,
  getPresentStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { boardCaller } from '../todo/todo-command'
import { watchDeadline } from './automation-watch-pr'

type WatchAnswer =
  | { ok: true; message: string; data: { id: string; until: string } }
  | { ok: false; message: string }

const ADO_PR_LINK = /^https?:\/\/dev\.azure\.com\/[^/]+\/[^/]+\/_git\/[^/]+\/pullrequest\/\d+/i

export function isAdoPullRequestLink(raw: string | undefined): boolean {
  return typeof raw === 'string' && ADO_PR_LINK.test(raw.trim())
}

/** --bot, --agent and the run flags belong to bot waits; an Azure DevOps wait has no run. */
const BOT_ONLY = ['bot', 'agent', 'model', 'effort', 'runs-in', 'results-to', 'name'] as const

export const watchAdoPullRequest: CommandHandler = async ({ flags, client, json }) => {
  if (client.isRemote) {
    throw new RuntimeClientError(
      'invalid_argument',
      'watch-pr de um PR do Azure DevOps roda no Arco desta máquina; rode sem host remoto.'
    )
  }
  const extra = BOT_ONLY.filter((flag) => flags.has(flag))
  if (extra.length > 0) {
    throw new RuntimeClientError(
      'invalid_argument',
      `watch-pr de um PR do Azure DevOps não usa ${extra.map((flag) => `--${flag}`).join(', ')}: a novidade volta para esta pane, sem bot`
    )
  }
  const prompt = getPresentStringFlag(flags, 'prompt')
  const response = await client.call<WatchAnswer>('board.watchAdoPr', {
    url: getRequiredStringFlag(flags, 'pr').trim(),
    until: watchDeadline(flags, Date.now()),
    ...(prompt ? { prompt } : {}),
    caller: boardCaller()
  })
  const answer = response.result
  if (!answer.ok) {
    throw new RuntimeClientError('invalid_argument', answer.message)
  }
  printResult({ ...response, result: answer }, json, (value) => value.message)
}

/** Arco: `automations watch-pr` with an Azure DevOps PR link goes to the board, for this pane. */
export function withAdoPullRequestWatch(github: CommandHandler): CommandHandler {
  return (context) =>
    isAdoPullRequestLink(getOptionalStringFlag(context.flags, 'pr'))
      ? watchAdoPullRequest(context)
      : github(context)
}
