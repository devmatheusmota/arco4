// Gives a freshly launched claude, codex or opencode the `arco` MCP server over HTTP, with the pane's
// own id in X-Arco-Session, so the server knows which pane calls without a process per agent.
// Claude: a 0600 --mcp-config file. Codex: -c overrides naming env vars. OpenCode: its inline config.
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TuiAgent } from '../../../shared/agent-launch/catalog/tui-agent'
import type { AgentStartupShell } from '../../../shared/agent-launch/startup/tui-agent-startup-shell'
import { SETUP_AGENT_SEQUENCE_STARTUP_COMMAND_ENV } from '../../../shared/agent-launch/startup/setup-agent-sequencing'
import { readOpenCodeInlineConfig } from '../../opencode/opencode-inline-config'
import { codexTomlString } from '../../mcp-servers/terminal/codex-terminal-mcp-args'
import { withArgs } from '../../mcp-servers/terminal/terminal-mcp-delivery'
import { arcoEndpoint, arcoMcpLaunchDir, type ArcoEndpoint } from '../arco-state'

export type ArcoTerminalMcpInput = {
  launchAgent: TuiAgent | undefined
  command: string | undefined
  /** Mutated: the delivery's variables are added. */
  env: Record<string, string>
  /** Mutated: a variable the delivery sets is no longer deleted. */
  envToDelete: string[]
  shell: AgentStartupShell
  cwd: string | undefined
  connectionId: string | undefined
  isFreshLaunch: boolean
}

type Delivery = { command: string | null; env?: Record<string, string> }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function launchOf(input: ArcoTerminalMcpInput, command: string) {
  return { servers: [], token: null, command, shell: input.shell, env: input.env, cwd: input.cwd }
}

function claudeDelivery(
  input: ArcoTerminalMcpInput,
  command: string,
  endpoint: ArcoEndpoint
): Delivery {
  const dir = arcoMcpLaunchDir()
  if (!dir) {
    return { command: null }
  }
  const session = input.env.ARCO_SESSION_ID ?? ''
  const name = createHash('sha256')
    .update(session || randomBytes(8).toString('hex'))
    .digest('hex')
    .slice(0, 16)
  const file = join(dir, `claude-${name}.json`)
  const headers = { 'X-Arco-Token': endpoint.token, 'X-Arco-Session': session }
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const config = { mcpServers: { arco: { type: 'http', url: `${endpoint.url}/mcp`, headers } } }
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 })
  // One token: --mcp-config takes every value after it, so a prompt after it would be read as one.
  return { command: withArgs(launchOf(input, command), ['claude'], [`--mcp-config=${file}`]) }
}

function codexDelivery(
  input: ArcoTerminalMcpInput,
  command: string,
  endpoint: ArcoEndpoint
): Delivery {
  const url = codexTomlString(`${endpoint.url}/mcp`, input.shell)
  if (!url) {
    return { command: null }
  }
  const key = 'mcp_servers.arco'
  const args = [
    '-c',
    `${key}.url=${url}`,
    '-c',
    `${key}.env_http_headers.X-Arco-Token='ARCO_MCP_TOKEN'`,
    '-c',
    `${key}.env_http_headers.X-Arco-Session='ARCO_SESSION_ID'`
  ]
  return {
    command: withArgs(launchOf(input, command), ['codex'], args),
    env: { ARCO_MCP_TOKEN: endpoint.token }
  }
}

function openCodeDelivery(
  input: ArcoTerminalMcpInput,
  command: string,
  endpoint: ArcoEndpoint
): Delivery {
  const given =
    input.env.OPENCODE_CONFIG_CONTENT ??
    (input.envToDelete.includes('OPENCODE_CONFIG_CONTENT')
      ? undefined
      : process.env.OPENCODE_CONFIG_CONTENT)
  const config = readOpenCodeInlineConfig(given)
  if (!config || (config.mcp !== undefined && !isRecord(config.mcp))) {
    return { command: null }
  }
  const mcp = isRecord(config.mcp) ? config.mcp : {}
  const headers = {
    'X-Arco-Token': endpoint.token,
    ...(input.env.ARCO_SESSION_ID ? { 'X-Arco-Session': input.env.ARCO_SESSION_ID } : {})
  }
  const nested = isRecord(mcp.servers) && typeof mcp.servers.type !== 'string'
  const server = {
    type: 'remote',
    url: `${endpoint.url}/mcp`,
    headers,
    ...(nested ? {} : { enabled: true })
  }
  const nextMcp = nested
    ? { ...mcp, servers: { ...(mcp.servers as Record<string, unknown>), arco: server } }
    : { ...mcp, arco: server }
  return { command, env: { OPENCODE_CONFIG_CONTENT: JSON.stringify({ ...config, mcp: nextMcp }) } }
}

function deliveryFor(
  input: ArcoTerminalMcpInput,
  command: string,
  endpoint: ArcoEndpoint
): Delivery {
  switch (input.launchAgent) {
    case 'claude':
      return claudeDelivery(input, command, endpoint)
    case 'codex':
      return codexDelivery(input, command, endpoint)
    case 'opencode':
    case 'opencode2':
      return openCodeDelivery(input, command, endpoint)
    default:
      return { command: null }
  }
}

/** The launch command with arco's server added; the command as given when arco has nothing to add. */
export function withArcoTerminalMcp(input: ArcoTerminalMcpInput): string | undefined {
  const endpoint = arcoEndpoint()
  if (
    !endpoint ||
    !input.isFreshLaunch ||
    input.connectionId ||
    !input.command ||
    !input.launchAgent
  ) {
    return input.command
  }
  const sequenced = input.env[SETUP_AGENT_SEQUENCE_STARTUP_COMMAND_ENV]
  let delivery: Delivery
  try {
    delivery = deliveryFor(input, sequenced ?? input.command, endpoint)
  } catch (error) {
    console.warn('[arco] this agent starts without the arco MCP server', error)
    return input.command
  }
  if (!delivery.command) {
    return input.command
  }
  for (const [key, value] of Object.entries(delivery.env ?? {})) {
    input.env[key] = value
    const at = input.envToDelete.indexOf(key)
    if (at !== -1) {
      input.envToDelete.splice(at, 1)
    }
  }
  if (sequenced !== undefined) {
    input.env[SETUP_AGENT_SEQUENCE_STARTUP_COMMAND_ENV] = delivery.command
    return input.command
  }
  return delivery.command
}
