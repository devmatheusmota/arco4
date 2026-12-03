// `orca todo`: the Arco task board. The board's own parser, formatter and runner, over Orca's
// `board.route` RPC with the calling front (its worktree) and pane, so `current` needs no id.
import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { TODO_CLI_USAGE } from '../../shared/arco-board/todo-cli-format'
import { runTodoCli, type TodoCliAnswer } from '../../shared/arco-board/todo-cli-run'
import type { CommandHandler } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'

const HELP_WORDS = new Set(['help', '--help', '-h'])

export type BoardCaller = { worktreeId?: string; paneKey?: string }

/** The front and pane Orca stamped on this terminal; empty outside an Orca pane. */
export function boardCaller(env: NodeJS.ProcessEnv = process.env): BoardCaller {
  const worktreeId = env.ORCA_WORKTREE_ID?.trim()
  const paneKey = env.ORCA_PANE_KEY?.trim()
  return { ...(worktreeId ? { worktreeId } : {}), ...(paneKey ? { paneKey } : {}) }
}

/** One board route; a refusal becomes an Error carrying the board's own message. */
export async function postBoardRoute(
  client: RuntimeClient,
  route: string,
  params: Record<string, unknown>,
  caller: BoardCaller = boardCaller()
): Promise<TodoCliAnswer> {
  const response = await client.call<TodoCliAnswer>('board.route', { route, params, caller })
  const answer = response.result
  if (!answer.ok) {
    throw new Error(answer.message ?? 'o quadro recusou o pedido')
  }
  return answer
}

function projectDir(cwd: string, raw: string): string {
  const expanded = raw.trim().replace(/^~(?=$|\/)/, homedir())
  const dir = resolve(cwd, expanded)
  let isDirectory: boolean
  try {
    isDirectory = statSync(dir).isDirectory()
  } catch {
    throw new Error(`orca todo project add: diretorio nao encontrado: ${dir}`)
  }
  if (!isDirectory) {
    throw new Error(`orca todo project add: nao e um diretorio: ${dir}`)
  }
  return dir
}

function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((done) =>
    rl.question(question, (answer) => {
      rl.close()
      done(answer)
    })
  )
}

export const TODO_HANDLERS: Record<string, CommandHandler> = {
  todo: async ({ client, cwd, rawArgs }) => {
    const args = [...(rawArgs ?? [])]
    if (args.length === 0 || HELP_WORDS.has(args[0]!)) {
      process.stdout.write(`orca todo: o quadro de tarefas do Arco\n\n${TODO_CLI_USAGE}\n`)
      return
    }
    try {
      await runTodoCli(args, {
        post: (route, payload) => postBoardRoute(client, route, payload),
        cwd,
        stdinIsTTY: Boolean(process.stdin.isTTY),
        resolveProjectDir: (raw) => projectDir(cwd, raw),
        ask,
        writeOut: (text) => process.stdout.write(text),
        writeErr: (text) => process.stderr.write(text)
      })
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
      process.exitCode = 1
    }
  }
}
