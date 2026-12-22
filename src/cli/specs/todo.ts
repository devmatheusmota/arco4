import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const TODO_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['todo'],
    argumentMode: 'passthrough',
    summary: "Arco's task board: tasks, their stages, the task of this front, projects",
    usage:
      'orca todo <list|show|current|link|add|edit|status|delete|project> [args...] (orca todo --help)',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Arguments go to the board as typed; `orca todo --help` lists every verb and flag.',
      "`orca todo current` is the task of the front this terminal runs in (its worktree; on a project's own folder, its tab); `orca todo link <ref>` ties a task to it."
    ],
    examples: [
      'orca todo list --json',
      'orca todo current',
      'orca todo link 3huyKANY',
      'orca todo status 3huyKANY task-validating',
      'orca todo add "[TASK] revisar o card" --project "Arco 4" --kind task'
    ]
  },
  {
    path: ['front', 'close'],
    summary: 'Close an Arco front: this one, or another by name or id',
    usage: 'orca front close [<front>] [--force] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'front', 'force'],
    positionalArgs: ['front'],
    notes: [
      'Without <front>, closes the front this terminal runs in. The app answers first and closes it right after, so the command works from inside the front it closes.',
      'A front with its own worktree: its panes close and the worktree is removed (the branch stays). Uncommitted changes refuse the close unless --force, which discards them.',
      "A front without a worktree is a tab on the project's folder: only that tab closes.",
      '<front> is a worktree id, display name, branch or folder from `orca worktree list`, or the title, handle or tab id of a tab from `orca terminal list`; the first 8 characters of the tab id, which the front reference in the app copies, are enough.',
      '`orca worktree rm` keeps refusing to stop the terminal running it; this command is the way to close a front from inside it.'
    ],
    examples: ['orca front close', 'orca front close refinamento-25458', 'orca front close --force']
  },
  {
    path: ['front', 'child'],
    summary: "Open a child front: a task tied to this front's task, in a worktree of its own",
    usage:
      'orca front child <title> [--preset <name>] [--project <name>] [--skill <name>] [--brief <text> | --brief-file <path>] [--kind <kind>] [--agent claude|codex|opencode] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'title',
      'preset',
      'project',
      'skill',
      'brief',
      'brief-file',
      'kind',
      'agent'
    ],
    positionalArgs: ['title'],
    notes: [
      'Run it inside a front that has a task (`orca todo current`): the child task records it as its mother, and the board shows the link on both cards.',
      'The child worktree is created as a child of this one. Its agent starts with `/<skill> <brief>` (or the brief alone), plus whose child it is and how to message this pane when it delivers.',
      "A preset (`orca front presets`) fills project, skill, brief, kind and agent; a flag typed wins over it. Without a project, the child takes the mother task's."
    ],
    examples: [
      'orca front child "[TASK] front da HU 32" --preset front-acme',
      'orca front child "[REVIEW] PR 9174" --skill pr-review --brief 9174',
      'orca front child "[TASK] migration" --project API --brief-file brief.md'
    ]
  },
  {
    path: ['front', 'presets'],
    summary: 'List the saved child-front presets',
    usage: 'orca front presets [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Presets live in front-presets.json in the board folder: a list of { name, project?, skill?, brief?, kind?, agent? }. The command prints the file path.'
    ],
    examples: ['orca front presets', 'orca front presets --json']
  },
  {
    path: ['front', 'mail-wake'],
    summary: "Wake this pane's Claude session on orchestration mail (run by Arco's Claude hook)",
    usage: 'orca front mail-wake',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      "Arco's Claude plugin runs it from SessionStart and Stop with asyncRewake. It peeks the pane's mail without reading it, and for mail not announced yet exits 2 with the orchestration notice, which wakes Claude without typing into its prompt.",
      'While it waits, the mailbox no longer types that notice into this pane; other agents still get it typed.'
    ],
    examples: ['orca front mail-wake']
  }
]
