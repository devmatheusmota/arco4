// What a claude started here is told about Arco 4: nothing in a repository hints at the board or
// at `orca todo`, and without it the agent works on a task it cannot move, or cannot find a front
// the user names. A few lines, appended to claude's own system prompt, since it costs context in
// every session.
import type { TuiAgent } from '../../shared/agent-launch/catalog/tui-agent'
import type { AgentStartupShell } from '../../shared/agent-launch/startup/tui-agent-startup-shell'
import { SETUP_AGENT_SEQUENCE_STARTUP_COMMAND_ENV } from '../../shared/agent-launch/startup/setup-agent-sequencing'
import { withArgs } from '../mcp-servers/terminal/terminal-mcp-delivery'
import { claudeSessionName } from './claude-session-name'

export const ARCO_BOARD_AGENT_CONTEXT = [
  'This session runs inside Arco 4. Its one command line is `orca`; there is no `arco` command and no arco MCP server here.',
  'A front is an Orca worktree: open one for a task with `orca worktree create --name <name> --agent claude --prompt <text> --todo <ref>`, or, from a front whose task it serves, a child front tied to that task with `orca front child <title> [--preset <name>] [--skill <name>] [--brief <text>]`, and close a front, this one included, with `orca front close`.',
  "Message another front's Claude with SendMessage to its session name, as ListAgents shows it: the front's name, or `<folder>-<first 8 characters of the tab id>` on a project's own folder; the receiver sees who wrote and the text. A front that runs no Claude gets `orca orchestration send --to <handle> --subject <text> --body <text>` instead (a chat agent, `orca agent send`), never text typed into its input.",
  'Before an outward action (a message sent for him, a comment, a merge), ask his ok with `orca todo ask` and wait for the answer in `orca orchestration check`.',
  "Keep the task board honest. Every task has a kind (review, pr, task, refinement, release, investigation, general) with stages of its own, listed by `orca todo show <ref>`: move it to the stage the work is in with `orca todo status <ref> <status>`. in-progress and review mean that kind's start and hand-back.",
  "`orca todo current` is the task of this front and `orca todo link <ref>` ties one to it; on a project's own folder (its main worktree) the front is the terminal tab, so the task belongs to that tab, never to the folder. `orca todo --help` lists the rest (list, add, edit, delete, project list|add). Do not edit the task board any other way.",
  'When the user names another front (a worktree name such as refinamento-25862, or 8 hex characters: the start of the tabId of a tab on a project folder), find its terminal handle with `orca terminal list --worktree name:<front> --json` or, for a tab, in `orca terminal list --json`, and read it with `orca terminal read --terminal <handle> --screen`.'
].join(' ')

// A launch that already names its session keeps that name.
const NAMED_COMMAND = /(^|\s)(-n|--name)(\s|=)/

// Set once the board's services start: only the Arco 4 app has a board to point agents at.
let boardRunning = false

export function markArcoBoardRunning(): void {
  boardRunning = true
}

export type ArcoBoardSpawn = {
  args: { connectionId?: string | null }
  cwd: string | undefined
  launchCommand: string | undefined
  preAdoptedStablePane?: unknown
}

export type ArcoBoardLaunch = {
  launchAgent: TuiAgent | undefined
  command: string | undefined
  env: Record<string, string>
  shell: AgentStartupShell
}

/**
 * The launch command with the board context; the command as given for any other launch. A setup
 * sequence carries the agent's command in the env, so the context goes there instead.
 */
export function withArcoBoardContext(
  spawn: ArcoBoardSpawn,
  { launchAgent, command, env, shell }: ArcoBoardLaunch
): string | undefined {
  // A remote host's claude runs another machine's Orca, whose board this is not.
  if (
    !boardRunning ||
    !command ||
    launchAgent !== 'claude' ||
    spawn.preAdoptedStablePane ||
    spawn.launchCommand === undefined ||
    spawn.args.connectionId
  ) {
    return command
  }
  const sequenced = env[SETUP_AGENT_SEQUENCE_STARTUP_COMMAND_ENV]
  const name = NAMED_COMMAND.test(sequenced ?? command) ? '' : claudeSessionName(env, spawn.cwd)
  const appended = withArgs(
    {
      servers: [],
      token: null,
      command: sequenced ?? command,
      shell,
      env,
      cwd: spawn.cwd
    },
    ['claude'],
    ['--append-system-prompt', ARCO_BOARD_AGENT_CONTEXT, ...(name ? ['--name', name] : [])]
  )
  if (!appended) {
    return command
  }
  if (sequenced !== undefined) {
    env[SETUP_AGENT_SEQUENCE_STARTUP_COMMAND_ENV] = appended
    return command
  }
  return appended
}
