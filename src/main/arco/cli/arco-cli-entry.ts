// Entry of Arco 4's `arco` CLI, run by the launcher in each pane's PATH under ELECTRON_RUN_AS_NODE.
// Plain Node only: no Electron, no main-process modules.
import { appVersion, ArcoCliError, writeErr, writeOut } from './arco-cli-client'
import { arcoUsage, findArcoCliCommand, registerArcoCliCommands } from './arco-cli-registry'
import { ARCO_BOARD_CLI_COMMANDS } from './arco-cli-board-commands'
import { ARCO_SESSION_CLI_COMMANDS } from './arco-cli-session-commands'

registerArcoCliCommands(ARCO_SESSION_CLI_COMMANDS)
registerArcoCliCommands(ARCO_BOARD_CLI_COMMANDS)

const HELP = new Set(['help', '--help', '-h'])
const VERSION = new Set(['version', '--version', '-v'])

async function printVersion(): Promise<void> {
  const own = process.env.ARCO_CLI_VERSION || '0.0.0'
  writeOut(`arco ${own}\n`)
  const app = await appVersion()
  if (app && app !== own) {
    writeOut(`app  ${app}  (versao do app aberto)\n`)
  }
}

async function main(argv: string[]): Promise<number> {
  const [first, ...rest] = argv
  if (first === undefined || HELP.has(first)) {
    writeOut(`${arcoUsage()}\n`)
    return 0
  }
  if (VERSION.has(first)) {
    await printVersion()
    return 0
  }
  const command = findArcoCliCommand(first)
  if (!command) {
    writeErr('arco: subcomando nao reconhecido\n')
    return 1
  }
  if (rest.some((arg) => HELP.has(arg) && arg !== 'help')) {
    writeOut(`${command.help}\n`)
    return 0
  }
  await command.run(rest)
  return 0
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (error: unknown) => {
    const message =
      error instanceof ArcoCliError || error instanceof Error ? error.message : String(error)
    writeErr(`${message}\n`)
    process.exit(1)
  }
)
