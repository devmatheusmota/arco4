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
  }
]
