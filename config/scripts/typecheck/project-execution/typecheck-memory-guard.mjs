import { runProcessSync } from '@orca/process-host'
import { freemem } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'

const BYTES_PER_GIB = 1024 ** 3
const ADMISSION_POLL_MS = 5_000
// Past MemoryHigh the kernel reclaims this compiler's own pages, so an underestimated heap slows the typecheck, not the desktop.
const MEMORY_HIGH_HEADROOM = 1.25
const SCOPE_ARGS = ['--user', '--scope', '--quiet', '--collect']

// The OS, node itself, and the runner agent need their share; the rest is what tsc may hold.
export function admissibleHeapGib(availableBytes) {
  return Math.max(1, (availableBytes / BYTES_PER_GIB) * 0.75)
}

// MemAvailable on Linux: other worktrees' agents, builds and tests share the host, so installed RAM overstates the budget.
export function readAvailableMemoryBytes() {
  return freemem()
}

// A project waits while siblings run and free memory cannot fit it; alone it always starts, so the run progresses.
export function createMemoryAdmission({
  readAvailableMemory = readAvailableMemoryBytes,
  sleep = delay,
  log = console.error,
  pollMs = ADMISSION_POLL_MS
} = {}) {
  let reservedGib = 0
  const fits = (project, availableBytes) =>
    reservedGib === 0 || admissibleHeapGib(availableBytes) >= reservedGib + project.heapGib
  return {
    async acquire(project) {
      let announced = false
      for (;;) {
        const availableBytes = readAvailableMemory()
        if (fits(project, availableBytes)) {
          reservedGib += project.heapGib
          return
        }
        if (!announced) {
          announced = true
          log(
            `typecheck: ${project.config} waits for memory (${(availableBytes / BYTES_PER_GIB).toFixed(1)} GiB available, ${reservedGib + project.heapGib} GiB needed with running projects)`
          )
        }
        await sleep(pollMs)
      }
    },
    release(project) {
      reservedGib -= project.heapGib
    }
  }
}

// Linux desktops run a user systemd manager; CI runners and WSL without systemd fall back to a plain spawn.
export function supportsMemoryScope({
  platform = process.platform,
  env = process.env,
  execute = runProcessSync
} = {}) {
  if (platform !== 'linux' || env.ORCA_TYPECHECK_MEMORY_SCOPE === '0') {
    return false
  }
  try {
    return (
      execute({ program: 'systemd-run', args: [...SCOPE_ARGS, '--', 'true'], timeoutMs: 5_000 })
        .code === 0
    )
  } catch {
    return false
  }
}

export function withMemoryScope(command, heapGib) {
  const memoryHigh = Math.ceil(heapGib * MEMORY_HIGH_HEADROOM * BYTES_PER_GIB)
  return {
    ...command,
    program: 'systemd-run',
    args: [...SCOPE_ARGS, '-p', `MemoryHigh=${memoryHigh}`, '--', command.program, ...command.args]
  }
}
