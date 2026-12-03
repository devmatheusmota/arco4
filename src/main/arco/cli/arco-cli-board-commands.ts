// `arco todo` and `arco project`: the board's parser, formatter and runner over this CLI's post,
// and `project add` with Arco 3's directory checks.
import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { TODO_CLI_USAGE } from '../../../shared/arco-board/todo-cli-format'
import { runTodoCli, type TodoCliIo } from '../../../shared/arco-board/todo-cli-run'
import { isRecord } from '../arco-json'
import { ArcoCliError, post, writeErr, writeOut } from './arco-cli-client'
import { formatProjectTable } from './arco-cli-format'
import type { ArcoCliCommand } from './arco-cli-registry'
import { runList } from './arco-cli-session-commands'

function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((done) =>
    rl.question(question, (answer) => {
      rl.close()
      done(answer)
    })
  )
}

function todoIo(): TodoCliIo {
  const sessionId = process.env.ARCO_SESSION_ID
  return {
    post: (route, payload) => post(route, payload),
    env: sessionId ? { ARCO_SESSION_ID: sessionId } : {},
    cwd: process.cwd(),
    stdinIsTTY: Boolean(process.stdin.isTTY),
    ask,
    writeOut,
    writeErr
  }
}

function projectDir(raw: string | null): string {
  if (raw === null) {
    throw new ArcoCliError('arco project add: informe o diretorio com --cwd <dir>')
  }
  if (!raw.trim()) {
    throw new ArcoCliError('arco project add: --cwd sem diretorio')
  }
  const expanded = raw.trim().replace(/^~(?=$|\/)/, homedir())
  const dir = resolve(process.cwd(), expanded)
  let isDirectory: boolean
  try {
    isDirectory = statSync(dir).isDirectory()
  } catch {
    throw new ArcoCliError(`arco project add: diretorio nao encontrado: ${dir}`)
  }
  if (!isDirectory) {
    throw new ArcoCliError(`arco project add: nao e um diretorio: ${dir}`)
  }
  return dir
}

async function runProjectAdd(args: readonly string[]): Promise<void> {
  const words: string[] = []
  let cwd: string | null = null
  let json = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!
    if (arg === '--cwd' || arg === '--dir') {
      cwd = args[++index] ?? ''
    } else if (arg === '--json') {
      json = true
    } else if (arg.startsWith('--')) {
      throw new ArcoCliError(`arco project add: opcao desconhecida: ${arg}`)
    } else {
      words.push(arg)
    }
  }
  const dir = projectDir(cwd)
  const name = words.join(' ').trim()
  const result = await post('project/add', { ...(name ? { name } : {}), cwd: dir })
  const project = isRecord(result.data?.project) ? result.data.project : {}
  if (json) {
    return writeOut(`${JSON.stringify(project)}\n`)
  }
  const id = typeof project.id === 'string' ? project.id.slice(0, 8) : ''
  writeOut(`criado  ${id}  ${String(project.name ?? name)}  ${String(project.defaultCwd ?? dir)}\n`)
}

async function runProject(args: string[]): Promise<void> {
  const [verb, ...rest] = args
  if (verb === 'list' || verb === 'ls') {
    return runList('project list', 'project/list', 'projects', formatProjectTable, rest, {
      cwd: process.cwd()
    })
  }
  if (verb === 'add' || verb === 'new' || verb === 'create') {
    return runProjectAdd(rest)
  }
  throw new ArcoCliError(`arco project: subcomando desconhecido: ${verb ?? ''} (use: list, add)`)
}

export const ARCO_BOARD_CLI_COMMANDS: readonly ArcoCliCommand[] = [
  {
    name: 'todo',
    summary: `  arco todo list              as tarefas do quadro
  arco todo show <ref>        uma tarefa inteira: notas, tags, card do ADO
  arco todo add <titulo>      cria uma tarefa
  arco todo edit <ref> ...    edita uma tarefa; status, notas, --ado`,
    help: TODO_CLI_USAGE,
    run: (args) => runTodoCli(args, todoIo())
  },
  {
    name: 'project',
    summary: `  arco project list           os projetos e o diretorio de cada um
  arco project add <nome>     cadastra um projeto com --cwd <dir>`,
    help: `  arco project list [--json]
      lista os projetos: id curto, nome e diretorio padrao. * marca o projeto
      que recebe o que for criado neste diretorio sem --project

  arco project add [<nome>] --cwd <dir> [--json]
      cadastra um projeto; sem nome, usa o nome da pasta`,
    run: runProject
  }
]
