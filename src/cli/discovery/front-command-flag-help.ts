/** Arco: flag help of `orca front`, scoped by command. */
export const FRONT_COMMAND_FLAG_HELP: Record<string, Record<string, string>> = {
  'front close': {
    front: '--front <front>        Front to close, by name or id; also accepted positionally',
    force: '--force                Close the front even with uncommitted changes, discarding them'
  },
  'front child': {
    title: '--title <text>         Title of the child task (also accepted positionally)',
    preset: '--preset <name>        Saved preset from `orca front presets`',
    project: "--project <name>       Board project (default: the mother task's)",
    skill: '--skill <name>         Skill the child agent starts with, as /<name> <brief>',
    brief: '--brief <text>         Brief for the child: the skill arguments and the task note',
    'brief-file': '--brief-file <path>    Read the brief from a file',
    kind: '--kind <kind>          Task kind: task, review, pr, refinement, investigation, release, general',
    agent: '--agent <id>           Agent of the child front: claude (default), codex or opencode'
  }
}
