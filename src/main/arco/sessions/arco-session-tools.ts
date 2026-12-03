// The pane, front and project tools, with Arco 3's names, schemas, descriptions and output shapes.
import type { ArcoTool, ArcoToolProperty } from '../mcp/arco-mcp-tool'
import { openUrlInSystemBrowser } from './arco-open-url'

export const SEND_TEXT_MAX = 100_000
const AGENT_ENUM = ['claude', 'codex', 'opencode', 'shell'] as const

const pane: ArcoToolProperty = {
  type: 'string',
  description: 'Pane reference like pa-3576, as session_list prints it',
  minLength: 1
}

const asRecord = (data: unknown): Record<string, unknown> =>
  data && typeof data === 'object' ? { ...(data as Record<string, unknown>) } : {}

export const ARCO_SESSION_TOOLS: readonly ArcoTool[] = [
  {
    name: 'session_list',
    description:
      'Panes open in Arco: reference (pa-1234), front, agent, status, project, name and directory. `current: true` marks the pane calling. Status `asking` means the agent has a dialog open for the person (a question, a plan to approve, a permission), and `asking` names the tool that opened it.',
    properties: {},
    readOnly: true,
    route: 'session/list',
    payload: () => ({}),
    result: (data) => ({ sessions: asRecord(data).sessions ?? [] })
  },
  {
    name: 'session_send',
    description:
      "Types text into a running pane and submits it. The receiving agent is told who sent it and how to answer. Refused when the pane is not running, and while it is `asking`: typed into an open dialog, the text would answer it in the person's place.",
    properties: {
      target: pane,
      text: {
        type: 'string',
        description: 'What to deliver',
        minLength: 1,
        maxLength: SEND_TEXT_MAX
      },
      raw: { type: 'boolean', description: 'Leave out the line that names you as the sender' }
    },
    required: ['target', 'text'],
    route: 'session/send',
    payload: (args) => ({
      target: args.target,
      text: args.text,
      ...(args.raw ? { raw: true } : {})
    })
  },
  {
    name: 'session_open',
    description:
      'Opens a pane. Without `group` it lands in the front of the pane calling and shares its worktree; a `group` name that matches no front opens that front. Without `prompt` the agent starts idle and does nothing until it gets a message.',
    properties: {
      agent: { type: 'string', description: 'Agent to start (default claude)', enum: AGENT_ENUM },
      project: {
        type: 'string',
        description: 'Project name or id (default: the one owning the caller directory)'
      },
      group: { type: 'string', description: 'Front name, or the reference of a pane inside it' },
      name: { type: 'string', description: 'Pane name (default: the task title, then the agent)' },
      prompt: {
        type: 'string',
        description:
          'First message typed into the new session. Leave it out and the agent waits idle; a task tied through `todo` is not sent to it'
      },
      todo: { type: 'string', description: 'Task to tie to the new session' },
      worktree: {
        type: 'string',
        description: 'inherit (default), new for an isolated worktree, none for the project tree',
        enum: ['inherit', 'new', 'none']
      },
      force: { type: 'boolean', description: 'Take the task even when another session holds it' }
    },
    route: 'session',
    payload: (args) => ({
      agent: args.agent ?? 'claude',
      worktree: args.worktree ?? 'inherit',
      ...pick(args, ['project', 'group', 'name', 'prompt', 'todo', 'force'])
    }),
    result: (data) => asRecord(data)
  },
  {
    name: 'session_close',
    description:
      'Closes one pane; its front stays open. A pane with a worktree of its own deletes it too, and needs `confirm: true`.',
    properties: {
      target: pane,
      confirm: { type: 'boolean', description: 'Also delete the worktree the pane owns' }
    },
    required: ['target'],
    destructive: true,
    route: 'session/close',
    payload: (args) => ({ target: args.target, ...(args.confirm ? { confirmed: true } : {}) })
  },
  {
    name: 'group_list',
    description: 'Fronts of work open in every project, with the panes in each.',
    properties: {},
    readOnly: true,
    route: 'group/list',
    payload: () => ({}),
    result: (data) => ({ groups: asRecord(data).groups ?? [] })
  },
  {
    name: 'group_close',
    description:
      'Closes a front and every pane in it, the calling pane included when it sits there. A front with a worktree of its own deletes it too, and needs `confirm: true`. The answer says when the worktree stayed on disk.',
    properties: {
      target: {
        type: 'string',
        description:
          'Front: its id from group_list, a piece of its name no other front has, or the reference of a pane inside it (pa-3576, or "current" for yours)',
        minLength: 1
      },
      confirm: { type: 'boolean', description: 'Also delete the worktree the front owns' }
    },
    required: ['target'],
    destructive: true,
    route: 'group/close',
    payload: (args) => ({ target: args.target, ...(args.confirm ? { confirmed: true } : {}) }),
    result: (data) => asRecord(data)
  },
  {
    name: 'project_list',
    description:
      'Projects and their directories; `current: true` marks the one owning the caller directory. Other tools take the name as `project`.',
    properties: {},
    readOnly: true,
    route: 'project/list',
    payload: () => ({}),
    result: (data) => ({ projects: asRecord(data).projects ?? [] })
  },
  {
    name: 'open_url',
    description:
      'Opens a web page in the default browser and brings the browser to the front, like the "Open in browser" item of the link menu. Only http and https addresses.',
    properties: {
      url: {
        type: 'string',
        description: 'Address to open, starting with http:// or https://',
        minLength: 1
      }
    },
    required: ['url'],
    openWorld: true,
    run: (args) => openUrlInSystemBrowser(String(args.url))
  }
]

function pick(args: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(
    keys.filter((key) => args[key] !== undefined).map((key) => [key, args[key]])
  )
}
