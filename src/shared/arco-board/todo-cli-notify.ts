// `orca todo notify <texto> [--title <titulo>]`: a desktop notice for him, from a quiet automation.
import type { TodoCliIo } from './todo-cli-run'
import { todoUsageError } from './todo-cli-usage'

export async function runTodoNotify(args: readonly string[], io: TodoCliIo): Promise<void> {
  const words: string[] = []
  let title: string | undefined
  let json = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!
    if (arg === '--title') {
      title = args[++index]
      if (!title) {
        throw todoUsageError('notify', 'orca todo notify: --title pede um titulo')
      }
    } else if (arg === '--json') {
      json = true
    } else if (arg.startsWith('--')) {
      throw todoUsageError('notify', `orca todo notify: opcao desconhecida: ${arg}`)
    } else {
      words.push(arg)
    }
  }
  const body = words.join(' ').trim()
  if (!body) {
    throw todoUsageError('notify', 'orca todo notify: informe o texto do aviso')
  }
  const answer = await io.post('notify', { text: body, ...(title ? { title } : {}) })
  io.writeOut(json ? `${JSON.stringify(answer)}\n` : `${answer.message ?? 'aviso mostrado'}\n`)
}
