// `arco session`, `arco group` and `arco project`: Arco 3's flags, messages and exit codes.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ArcoCliError, post, sessionScope, writeOut } from './arco-cli-client'
import { formatGroupTable, formatProjectTable, formatSessionTable } from './arco-cli-format'
import type { ArcoCliCommand } from './arco-cli-registry'
import { confirmOnTty } from './arco-cli-confirm'
import { recordList } from '../arco-json'

const SEND_TEXT_MAX = 100_000
const SESSION_SUBCOMMANDS = 'list, send, rename, new'

function onlyJsonFlag(command: string, args: readonly string[]): boolean {
  const unknown = args.find((arg) => arg !== '--json')
  if (unknown) {
    throw new ArcoCliError(`arco ${command}: opcao desconhecida: ${unknown}`)
  }
  return args.includes('--json')
}

async function runList(
  command: string,
  route: string,
  key: string,
  format: (rows: Record<string, unknown>[]) => string,
  args: readonly string[],
  payload: Record<string, unknown>
): Promise<void> {
  const json = onlyJsonFlag(command, args)
  const result = await post(route, payload)
  const rows = recordList(result.data?.[key])
  writeOut(json ? `${JSON.stringify(rows)}\n` : format(rows))
}

function targetAndYes(command: string, args: readonly string[], missing: string) {
  let target: string | null = null
  let yes = false
  for (const arg of args) {
    if (arg === '--yes' || arg === '-y') {
      yes = true
    } else if (arg.startsWith('--')) {
      throw new ArcoCliError(`arco ${command}: opcao desconhecida: ${arg}`)
    } else if (target === null) {
      target = arg
    } else {
      throw new ArcoCliError(`arco ${command}: argumento a mais: ${arg}`)
    }
  }
  if (!target) {
    throw new ArcoCliError(`arco ${command}: ${missing}`)
  }
  return { target, yes }
}

export function parseSessionSend(args: readonly string[]) {
  const words: string[] = []
  let target: string | null = null
  let prompt: string | null = null
  let file: string | null = null
  let raw = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!
    if (arg === '--prompt') {
      prompt = args[++index] ?? ''
    } else if (arg === '--raw') {
      raw = true
    } else if (arg === '--file') {
      file = args[++index] ?? ''
    } else if (arg.startsWith('--')) {
      throw new ArcoCliError(`arco session send: opcao desconhecida: ${arg}`)
    } else if (target === null) {
      target = arg
    } else {
      words.push(arg)
    }
  }
  if (!target) {
    throw new ArcoCliError('arco session send: informe o pane de destino (pa-3576 ou current)')
  }
  const loose = words.join(' ').trim()
  const flagged = (prompt ?? '').trim()
  if (loose && flagged) {
    throw new ArcoCliError('arco session send: use o texto solto ou --prompt, nao os dois')
  }
  const text = loose || flagged
  if (text && file) {
    throw new ArcoCliError('arco session send: use o texto ou --file, nao os dois')
  }
  return { target, text: text || null, file: file || null, raw }
}

function readSendText(parsed: ReturnType<typeof parseSessionSend>): string {
  if (parsed.file) {
    try {
      return readFileSync(resolve(process.cwd(), parsed.file), 'utf8')
    } catch {
      throw new ArcoCliError(`arco session send: nao consegui ler ${parsed.file}`)
    }
  }
  if (parsed.text) {
    return parsed.text
  }
  if (process.stdin.isTTY) {
    return ''
  }
  try {
    return readFileSync(0, 'utf8')
  } catch {
    return ''
  }
}

async function runSessionSend(args: string[]): Promise<void> {
  const parsed = parseSessionSend(args)
  const text = readSendText(parsed).trim()
  if (!text) {
    throw new ArcoCliError('arco session send: nao ha texto para enviar')
  }
  if (text.length > SEND_TEXT_MAX) {
    throw new ArcoCliError(
      `arco session send: ${text.length} caracteres passam do limite de ${SEND_TEXT_MAX}; use --file com um caminho e peca para o agente ler`
    )
  }
  const payload = { target: parsed.target, text, ...(parsed.raw ? { raw: true } : {}) }
  const result = await post('session/send', { ...payload, ...sessionScope() })
  writeOut(`${result.message || 'mensagem entregue'}\n`)
}

export function parseSessionOpen(args: readonly string[]): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    agent: 'claude',
    cwd: process.cwd(),
    worktree: 'inherit',
    ...sessionScope()
  }
  const valued: Record<string, string> = {
    '--agent': 'agent',
    '--project': 'project',
    '--name': 'name',
    '--prompt': 'prompt',
    '--group': 'group',
    '--todo': 'todo'
  }
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index]!
    if (valued[flag]) {
      payload[valued[flag]] = args[++index]
    } else if (flag === '--worktree') {
      payload.worktree = 'new'
    } else if (flag === '--no-worktree') {
      payload.worktree = 'none'
    } else if (flag === '--force') {
      payload.force = true
    } else if (!flag.startsWith('--')) {
      throw new ArcoCliError(
        `arco session: subcomando desconhecido: ${flag} (use: ${SESSION_SUBCOMMANDS})`
      )
    } else {
      throw new ArcoCliError(`arco session: opcao desconhecida: ${flag}`)
    }
  }
  return payload
}

async function runSessionRename(args: string[]): Promise<void> {
  const words: string[] = []
  let session: string | null = null
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!
    if (arg === '--session') {
      session = args[++index] ?? null
    } else if (arg.startsWith('--')) {
      throw new ArcoCliError(`arco session rename: opcao desconhecida: ${arg}`)
    } else {
      words.push(arg)
    }
  }
  const name = words.join(' ').trim()
  if (!name) {
    throw new ArcoCliError('arco session rename: informe o nome novo')
  }
  const result = await post('session/rename', {
    name,
    ...(session ? { session } : {}),
    ...sessionScope()
  })
  writeOut(`${result.message || 'sessao renomeada'}\n`)
}

async function runSession(args: string[]): Promise<void> {
  const [verb, ...rest] = args
  if (verb === 'list' || verb === 'ls') {
    return runList(
      'session list',
      'session/list',
      'sessions',
      formatSessionTable,
      rest,
      sessionScope()
    )
  }
  if (verb === 'send' || verb === 'msg') {
    return runSessionSend(rest)
  }
  if (verb === 'close' || verb === 'rm') {
    const { target, yes } = targetAndYes('session close', rest, 'informe o pane (pa-3576)')
    const payload = { target, ...(yes ? { confirmed: true } : {}), ...sessionScope() }
    const result = await post('session/close', payload)
    return writeOut(`${result.message || 'pane fechado'}\n`)
  }
  if (verb === 'rename' || verb === 'name') {
    return runSessionRename(rest)
  }
  const flags = verb === 'new' || verb === 'create' ? rest : args
  const result = await post('session', parseSessionOpen(flags))
  writeOut(`${result.message || 'sessao criada'}\n`)
}

async function runGroup(args: string[]): Promise<void> {
  const [verb, ...rest] = args
  if (verb === 'list' || verb === 'ls') {
    return runList('group list', 'group/list', 'groups', formatGroupTable, rest, {})
  }
  if (verb === 'close' || verb === 'rm') {
    const { target, yes } = targetAndYes(
      'group close',
      rest,
      'informe a frente (id ou trecho do nome) ou uma sessao dela (pa-3576 ou current)'
    )
    if (!yes) {
      const question = `fechar a frente indicada por "${target}" e apagar a worktree dela, se tiver? [s/N] `
      if (!(await confirmOnTty('arco group close', question))) {
        return writeOut('cancelado\n')
      }
    }
    const result = await post('group/close', { target, confirmed: true, ...sessionScope() })
    return writeOut(`${result.message || 'frente fechada'}\n`)
  }
  throw new ArcoCliError(`arco group: subcomando desconhecido: ${verb ?? ''} (use: list, close)`)
}

async function runProject(args: string[]): Promise<void> {
  const [verb, ...rest] = args
  if (verb === 'list' || verb === 'ls') {
    return runList('project list', 'project/list', 'projects', formatProjectTable, rest, {
      cwd: process.cwd()
    })
  }
  throw new ArcoCliError(`arco project: subcomando desconhecido: ${verb ?? ''} (use: list)`)
}

export const ARCO_SESSION_CLI_COMMANDS: readonly ArcoCliCommand[] = [
  {
    name: 'session',
    summary: `  arco session list           quem esta aberto agora; o seu pane vem com *
  arco session close <ref>    fecha um pane; a frente continua aberta, mesmo vazia
  arco session send <ref> ... manda texto para outro pane; ele responde la
  arco session [opcoes]       abre um pane novo, na sua frente`,
    help: SESSION_HELP(),
    run: runSession
  },
  {
    name: 'group',
    summary: `  arco group list             as frentes de trabalho abertas
  arco group close <ref>      fecha uma frente e a worktree dela`,
    help: `  arco group list [--json]
      lista as frentes de trabalho abertas: id curto, nome, projeto e as sessoes
      de cada uma

  arco group close <ref> [--yes]
      fecha uma frente, com as sessoes dela; se a frente criou uma worktree,
      ela tambem e apagada
      <ref> e a frente: o id dela (a primeira coluna de "arco group list") ou
      um trecho do nome que so ela tenha; ou uma sessao dela (pa-3576, current).`,
    run: runGroup
  },
  {
    name: 'project',
    summary: '  arco project list           os projetos e o diretorio de cada um',
    help: `  arco project list [--json]
      lista os projetos: id curto, nome e diretorio padrao. * marca o projeto
      que recebe o que for criado neste diretorio sem --project`,
    run: runProject
  }
]

function SESSION_HELP(): string {
  return `  arco session [opcoes]       cria uma sessao de agente
      --agent claude|codex|opencode|shell   (padrao: claude)
      --group <nome|ref>      abre em outra frente; nome que nao existe abre uma
                              frente nova; sem isso, na frente deste pane
      --project <nome|id>     projeto alvo; sem isso, deduz pelo diretorio atual;
                              um projeto que nao existe falha (arco project list)
      --name <rotulo>         nome do pane
      --prompt <texto>        texto enviado ao agente ao abrir
      --worktree              forca worktree nova; recusado quando a frente ja
                              tem uma, em vez de entrar nela calado
      --no-worktree           forca a mesma arvore

  arco session list [--json]
      lista as sessoes abertas: referencia curta, frente, agente, estado e nome

  arco session send <ref> <texto>
      manda texto para um pane que ja esta aberto; espera o rascunho de quem
      digita no pane sair do campo antes de entrar
      <ref> e a referencia curta (pa-3576, ou so 3576), o id do pane, ou "current"
      --prompt <texto>        o mesmo que o texto solto
      --file <caminho>        le o texto de um arquivo
      --raw                   entrega so o texto, sem a linha que diz quem mandou
      sem texto e sem --file, le da entrada padrao: git log | arco session send pa-3576

  arco session close <ref> [--yes]
      fecha um pane; a frente e os outros panes dela continuam abertos

  arco session rename <nome> [--session <id|current>]
      renomeia a sessao; sem --session, a que roda neste terminal`
}
