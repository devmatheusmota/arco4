// The escuta CLI on this machine: its open items, and marking one as a task, done or discarded through
// its own `escuta item` command, so the escuta keeps owning its store.
import { access, constants } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { runProcess } from '@orca/process-host'
import {
  parseEscutaItems,
  type EscutaInbox,
  type EscutaItemAction
} from '../../shared/arco-board/escuta-items'

const TIMEOUT_MS = 20_000

const ESCUTA_VERB: Record<EscutaItemAction, string> = {
  task: 'tarefa',
  done: 'feito',
  discard: 'descartar'
}

/** The app's PATH often lacks ~/.local/bin, where the escuta installs itself. */
async function escutaProgram(): Promise<string | null> {
  if (process.platform === 'win32') {
    return null
  }
  const dirs = [...(process.env.PATH ?? '').split(delimiter), join(homedir(), '.local', 'bin')]
  for (const dir of dirs.filter(Boolean)) {
    const candidate = join(dir, 'escuta')
    if (
      await access(candidate, constants.X_OK).then(
        () => true,
        () => false
      )
    ) {
      return candidate
    }
  }
  return null
}

async function runEscuta(args: string[]): Promise<{ ok: boolean; stdout: string; error: string }> {
  const program = await escutaProgram()
  if (!program) {
    return { ok: false, stdout: '', error: 'escuta não instalada' }
  }
  const result = await runProcess({
    program,
    args,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeoutMs: TIMEOUT_MS
  })
  const error = result.timedOut
    ? 'a escuta não respondeu a tempo'
    : result.stderr.trim().split('\n').at(-1)?.slice(0, 200) || `saiu com ${result.code}`
  return { ok: result.code === 0 && !result.timedOut, stdout: result.stdout, error }
}

export async function readEscutaInbox(): Promise<EscutaInbox> {
  if (!(await escutaProgram())) {
    return { available: false, items: [] }
  }
  const run = await runEscuta(['itens', '--json'])
  if (!run.ok) {
    return { available: true, items: [], error: run.error }
  }
  try {
    return { available: true, items: parseEscutaItems(JSON.parse(run.stdout)) }
  } catch {
    return { available: true, items: [], error: 'a escuta devolveu uma lista ilegível' }
  }
}

export async function markEscutaItem(
  id: string,
  action: EscutaItemAction,
  note?: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const run = await runEscuta(['item', id, ESCUTA_VERB[action], ...(note ? ['--nota', note] : [])])
  return run.ok ? { ok: true } : { ok: false, message: `A escuta recusou: ${run.error}` }
}
