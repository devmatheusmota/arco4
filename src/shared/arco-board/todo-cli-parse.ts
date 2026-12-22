// argv parsing of `orca todo ...` (Arco 3 electron/cli.cjs); messages are pt-BR without accents.
import { parseDateKey } from './business-days'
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
  // Removed, still reserved: an old session's `todo plan` must fail, not add a task named "plan".
  'plan',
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
  step: string | null
  dueAt: string | null
  waitAnswer: boolean
  waitItem: string | null
  waitEvent: string | null
  force: boolean
}

/** A date flag's value, checked here so a typo answers with the usage, not with a route error. */
function dateValue(topic: 'add' | 'edit', flag: string, value: string | undefined): string {
  const date = parseDateKey(value)
  if (!date) {
    throw todoUsageError(
      topic,
      `orca todo ${topic}: ${flag} espera uma data AAAA-MM-DD, veio "${value ?? ''}"`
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
    step: null,
    dueAt: null,
    waitAnswer: false,
    waitItem: null,
    waitEvent: null,
    force: false
  }
  const words: string[] = []
  const valueFlags: Record<
    string,
    | 'project'
    | 'kind'
    | 'status'
    | 'priority'
    | 'notes'
    | 'adoRefInput'
    | 'session'
    | 'person'
    | 'step'
    | 'waitItem'
    | 'waitEvent'
  > = {
    '--project': 'project',
    '--kind': 'kind',
    '--status': 'status',
    '--priority': 'priority',
    '--notes': 'notes',
    '--ado': 'adoRefInput',
    '--session': 'session',
    '--person': 'person',
    '--step': 'step',
    '--wait-item': 'waitItem',
    '--wait-event': 'waitEvent'
  }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--tag') {
      parsed.tags.push(args[++index])
    } else if (arg === '--follow-up') {
      parsed.followUpAt = dateValue('add', arg, args[++index])
    } else if (arg === '--due') {
      parsed.dueAt = dateValue('add', arg, args[++index])
    } else if (arg === '--wait-answer') {
      parsed.waitAnswer = true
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
    '--person': 'person',
    '--step': 'step',
    '--wait-item': 'waitItem',
    '--wait-event': 'waitEvent'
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
    '--clear-step': 'clearStep',
    '--clear-due': 'clearDue',
    '--wait-answer': 'waitAnswer',
    '--clear-wait': 'clearWait',
    '--force': 'force'
  }
  for (let index = 0; index < rest.length; index += 1) {
    const flag = rest[index]
    if (flag === '--follow-up') {
      payload.followUpAt = dateValue('edit', flag, rest[++index])
    } else if (flag === '--due') {
      payload.dueAt = dateValue('edit', flag, rest[++index])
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
  if (payload.step && payload.clearStep) {
    throw todoUsageError('edit', 'orca todo edit: --step e --clear-step juntos se anulam')
  }
  if (payload.dueAt && payload.clearDue) {
    throw todoUsageError('edit', 'orca todo edit: --due e --clear-due juntos se anulam')
  }
  return payload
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
