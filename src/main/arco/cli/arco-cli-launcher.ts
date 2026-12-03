// Writes `<userData>/arco/bin/arco`, the launcher Arco 4's panes find first on PATH: it runs the CLI
// entry with this app's own executable in Node mode, packaged or in dev. /usr/bin/arco (Arco 3) is
// never touched.
import { access, chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const singleQuoted = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

/** The CLI entry beside main's bundle; out of app.asar when packaged, where Node mode reads it. */
export async function arcoCliEntryPath(mainDir: string): Promise<string> {
  const entry = join(mainDir, 'arco-cli-entry.js')
  const unpacked = entry.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2')
  if (unpacked === entry) {
    return entry
  }
  return access(unpacked).then(
    () => unpacked,
    () => entry
  )
}

export function arcoCliLauncherScript(options: {
  executable: string
  entry: string
  endpointFile: string
  version: string
}): string {
  return `#!/bin/sh
# Arco 4's arco CLI, written by Arco 4 at startup. The global /usr/bin/arco stays Arco 3's.
: "\${ARCO_ENDPOINT_FILE:=${options.endpointFile.replace(/[\\"$`]/g, '\\$&')}}"
export ARCO_ENDPOINT_FILE
ARCO_CLI_VERSION=${singleQuoted(options.version)}
export ARCO_CLI_VERSION
unset NODE_OPTIONS
ELECTRON_RUN_AS_NODE=1 exec ${singleQuoted(options.executable)} ${singleQuoted(options.entry)} "$@"
`
}

export async function writeArcoCliLauncher(binDir: string, script: string): Promise<string | null> {
  const path = join(binDir, 'arco')
  try {
    const current = await readFile(path, 'utf8').catch(() => null)
    if (current !== script) {
      await mkdir(binDir, { recursive: true, mode: 0o700 })
      // A shell reads scripts as it runs them; replace the file whole, never rewrite it in place.
      const temp = `${path}.${process.pid}.tmp`
      await writeFile(temp, script, { mode: 0o755 })
      await rename(temp, path)
    }
    await chmod(path, 0o755)
    return path
  } catch (error) {
    console.warn('[arco] could not write the arco CLI launcher', error)
    return null
  }
}
