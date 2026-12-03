// `arco` subcommands by module: each brings its words, its help block and its runner, so a feature
// (the board's `todo`, later) adds a module instead of editing the dispatcher.

export type ArcoCliCommand = {
  /** The first word, e.g. `session`. */
  name: string
  /** One line per verb for the summary at the top of `arco help`. */
  summary: string
  /** The detailed block printed by `arco help` and by `arco <name> --help`. */
  help: string
  run: (args: string[]) => Promise<void>
}

const commands = new Map<string, ArcoCliCommand>()

export function registerArcoCliCommands(entries: readonly ArcoCliCommand[]): void {
  for (const command of entries) {
    commands.set(command.name, command)
  }
}

export function findArcoCliCommand(name: string | undefined): ArcoCliCommand | undefined {
  return name ? commands.get(name) : undefined
}

export function arcoCliCommandNames(): string[] {
  return [...commands.keys()]
}

const HEADER = `arco — comanda o Arco 4 a partir do terminal.

O Arco organiza o trabalho em frentes; cada frente tem panes (sessoes de agente).
Um pane atende por uma referencia curta: pa-3576. A sua esta em $ARCO_PANE_ID.
`

const FOOTER = `
  arco --version              versao do arco e do app aberto
  arco help                   este texto; arco <comando> --help mostra so o bloco dele

Os subcomandos exigem o Arco 4 aberto: falam com o listener local dele.`

export function arcoUsage(): string {
  const all = [...commands.values()]
  return [
    HEADER,
    all.map((command) => command.summary).join('\n'),
    '\nDetalhe de cada um abaixo.\n',
    all.map((command) => command.help).join('\n\n'),
    FOOTER
  ].join('\n')
}
