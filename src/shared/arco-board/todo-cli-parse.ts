// argv parsing of `orca todo ...` (Arco 3 electron/cli.cjs); messages are pt-BR without accents.
import { parseDateKey } from './business-days'
import { ALL_STATUSES_HYPHEN, KIND_STATUSES_HYPHEN, TODO_KINDS } from './task-kinds'
import { todoUsageError, todoUsageTopic } from './todo-cli-usage'

/** Words that read as a subcommand: `orca todo show abc` must not become a task named "show abc". */
export const TODO_SUBCOMMANDS = new Set([
  'list',
  'ls',
  'show',
  'get',
  'view',
  'info',
  'add',
  'new',
  'create',
  'edit',
  'update',
  'set',
  'status',
  'delete',
  'del',
  'rm',
  'remove',
  'done',
  'complete',
  'close',
  'reopen',
  'open',
  'start',
  'move',
  'tag',
  'note',
  'notes',
  'current',
  'link',
  'project',
  'projects',
  'ask',
  'notify',
  'help'
])

/** A lone word that reads as a generated id (`nEoxCda2`), not as a title word (`deploy`, `22657`). */
export function looksLikeRef(word: string): boolean {
  if (!/^[A-Za-z0-9_-]{6,24}$/.test(word)) {
    return false
  }
  const mixedCase = /[a-z]/.test(word) && /[A-Z]/.test(word)
  const lettersAndDigits = /[A-Za-z]/.test(word) && /\d/.test(word)
  return mixedCase || lettersAndDigits || word.includes('_')
}

export type TodoAddArgs = {
  title: string
  tags: string[]
  project: string | null
  kind: string | null
  status: string | null
  priority: string | null
  notes: string | null
  adoRefInput: string | null
  session: string | null
  person: string | null
  followUpAt: string | null
  force: boolean
}

/** `--follow-up`'s value, checked here so a typo answers with the usage, not with a route error. */
function followUpValue(topic: 'add' | 'edit', value: string | undefined): string {
  const date = parseDateKey(value)
  if (!date) {
    throw todoUsageError(
      topic,
      `orca todo ${topic}: --follow-up espera uma data AAAA-MM-DD, veio "${value ?? ''}"`
    )
  }
  return date
}

/** Options first, every other word joined as the title; an unknown `--x` is an error. */
export function parseTodo(args: readonly string[]): TodoAddArgs {
  const parsed: TodoAddArgs = {
    title: '',
    tags: [],
    project: null,
    kind: null,
    status: null,
    priority: null,
    notes: null,
    adoRefInput: null,
    session: null,
    person: null,
    followUpAt: null,
    force: false
  }
  const words: string[] = []
  const valueFlags: Record<
    string,
    'project' | 'kind' | 'status' | 'priority' | 'notes' | 'adoRefInput' | 'session' | 'person'
  > = {
    '--project': 'project',
    '--kind': 'kind',
    '--status': 'status',
    '--priority': 'priority',
    '--notes': 'notes',
    '--ado': 'adoRefInput',
    '--session': 'session',
    '--person': 'person'
  }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--tag') {
      parsed.tags.push(args[++index])
    } else if (arg === '--follow-up') {
      parsed.followUpAt = followUpValue('add', args[++index])
    } else if (Object.hasOwn(valueFlags, arg)) {
      parsed[valueFlags[arg]] = args[++index]
    } else if (arg === '--force') {
      parsed.force = true
    } else if (arg.startsWith('--')) {
      throw todoUsageError('add', `orca todo: opcao desconhecida: ${arg}`)
    } else {
      words.push(arg)
    }
  }
  parsed.title = words.join(' ')
  parsed.tags = parsed.tags.filter(Boolean)
  return parsed
}

/** The bare `orca todo <titulo>` form, guarded against mistyped subcommands and lone ids. */
export function parseTodoImplicit(args: readonly string[]): TodoAddArgs {
  const first = args[0] ?? ''
  if (TODO_SUBCOMMANDS.has(first.toLowerCase())) {
    throw new Error(
      `orca todo: subcomando desconhecido: ${first}. Use: list | show | current | link | add | edit | status | delete | project (orca todo <subcomando> --help mostra o uso de cada um)`
    )
  }
  const parsed = parseTodo(args)
  const words = parsed.title.split(' ').filter(Boolean)
  const ref = words.length <= 3 ? words.find(looksLikeRef) : undefined
  if (ref) {
    throw new Error(
      `orca todo: "${ref}" parece o id de uma tarefa, nao um titulo. Use "orca todo show ${ref}" para ver, ou "orca todo add ${parsed.title}" para criar mesmo assim`
    )
  }
  return parsed
}

/** Only the flags that appear are sent, so an edit never clears a field it was not asked about. */
export function parseTodoEdit(args: readonly string[]): Record<string, unknown> {
  const [ref, ...rest] = args
  const payload: Record<string, unknown> = { ref: ref ?? '' }
  const push = (key: string, value: string | undefined): void => {
    if (value) {
      const current: unknown = payload[key]
      payload[key] = Array.isArray(current) ? [...current, value] : [value]
    }
  }
  const valueFlags: Record<string, string> = {
    '--title': 'title',
    '--kind': 'kind',
    '--status': 'status',
    '--priority': 'priority',
    '--notes': 'notes',
    '--append-notes': 'appendNotes',
    '--project': 'project',
    '--ado': 'adoRefInput',
    '--session': 'session',
    '--person': 'person'
  }
  const listFlags: Record<string, string> = {
    '--tag': 'tags',
    '--add-tag': 'addTags',
    '--remove-tag': 'removeTags'
  }
  const switches: Record<string, string> = {
    '--clear-ado': 'clearAdoRef',
    '--clear-session': 'clearSession',
    '--clear-person': 'clearPerson',
    '--clear-follow-up': 'clearFollowUp',
    '--force': 'force'
  }
  for (let index = 0; index < rest.length; index += 1) {
    const flag = rest[index]
    if (flag === '--follow-up') {
      payload.followUpAt = followUpValue('edit', rest[++index])
    } else if (Object.hasOwn(valueFlags, flag)) {
      payload[valueFlags[flag]] = rest[++index]
    } else if (Object.hasOwn(listFlags, flag)) {
      push(listFlags[flag], rest[++index])
    } else if (Object.hasOwn(switches, flag)) {
      payload[switches[flag]] = true
    } else {
      throw todoUsageError('edit', `orca todo edit: opcao desconhecida: ${flag}`)
    }
  }
  if (!payload.ref) {
    throw todoUsageError('edit', 'orca todo edit: informe a tarefa (id ou trecho do titulo)')
  }
  if (Object.keys(payload).length === 1) {
    throw todoUsageError('edit', 'orca todo edit: informe o que mudar')
  }
  if (payload.followUpAt && payload.clearFollowUp) {
    throw todoUsageError('edit', 'orca todo edit: --follow-up e --clear-follow-up juntos se anulam')
  }
  if (payload.person && payload.clearPerson) {
    throw todoUsageError('edit', 'orca todo edit: --person e --clear-person juntos se anulam')
  }
  return payload
}

export type TodoListArgs = {
  json: boolean
  kind: string | null
  status: string | null
  project: string | null
}

/** Unknown options, stray words and impossible statuses are refused, not ignored. */
export function parseTodoList(args: readonly string[]): TodoListArgs {
  const request: TodoListArgs = { json: false, kind: null, status: null, project: null }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--json') {
      request.json = true
    } else if (arg === '--kind' || arg === '--status' || arg === '--project') {
      const value = (args[++index] ?? '').trim()
      if (!value || value.startsWith('--')) {
        throw todoUsageError('list', `orca todo list: ${arg} sem valor`)
      }
      if (arg === '--kind') {
        request.kind = value
      } else if (arg === '--status') {
        request.status = value
      } else {
        request.project = value
      }
    } else if (arg.startsWith('-')) {
      throw todoUsageError('list', `orca todo list: opcao desconhecida: ${arg}`)
    } else {
      throw todoUsageError('list', `orca todo list: argumento a mais: ${arg}`)
    }
  }
  const kind = TODO_KINDS.find((entry) => entry === request.kind)
  if (request.kind && !kind) {
    throw todoUsageError(
      'list',
      `orca todo list: tipo desconhecido: ${request.kind} (use: ${TODO_KINDS.join(' | ')})`
    )
  }
  if (request.status) {
    const status = request.status.replace(/_/g, '-')
    const known = kind ? [...KIND_STATUSES_HYPHEN[kind], 'paused', 'done'] : ALL_STATUSES_HYPHEN
    if (!known.includes(status)) {
      throw todoUsageError(
        'list',
        `orca todo list: status desconhecido: ${request.status} (use: ${known.join(' | ')})`
      )
    }
    request.status = status
  }
  return request
}

/** One-task commands: leftovers are refused; only `--` marks an option (a short id may start with -). */
export function parseTodoTarget(
  verb: string,
  args: readonly string[],
  { flags = [], words: wanted = 1 }: { flags?: string[]; words?: number } = {}
): { words: string[]; has: (flag: string) => boolean } {
  const topic = todoUsageTopic(verb.split(' ')[0])
  const refuse = (message: string) => (topic ? todoUsageError(topic, message) : new Error(message))
  const words: string[] = []
  const seen = new Set<string>()
  for (const arg of args) {
    if (flags.includes(arg)) {
      seen.add(arg)
    } else if (arg.startsWith('--')) {
      throw refuse(`orca todo ${verb}: opcao desconhecida: ${arg}`)
    } else if (words.length < wanted) {
      words.push(arg)
    } else {
      throw refuse(
        `orca todo ${verb}: argumento a mais: ${arg} (trecho do titulo com espaco vai entre aspas)`
      )
    }
  }
  return { words, has: (flag) => seen.has(flag) }
}
