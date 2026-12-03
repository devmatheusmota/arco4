// The `arco` MCP server: streamable HTTP, POST only, JSON answers, no session state. Tools come from
// the registry; their routes are the CLI's, so both answer the same way.
import {
  arcoToolSchema,
  findArcoTool,
  forTools,
  listArcoTools,
  validateArcoToolArgs,
  type ArcoToolDispatch
} from './arco-mcp-tool'

const SUPPORTED_PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

export const ARCO_MCP_INSTRUCTIONS =
  'Arco\'s task board and panes, as typed tools. They cover what the `arco` shell command does; prefer them: arguments are validated, a refusal comes back as an error instead of a silent fallback, and output is never truncated. The server already knows which pane is calling, so `session: "current"` needs no id. Every task has a kind (review, pr, task, refinement, release, investigation, general) with stages of its own: move it to the stage the work is in as it moves. in-progress and review still mean that kind\'s start and hand-back.'

type JsonRpcError = { code: number; message: string }
type Outcome = { result: unknown } | { error: JsonRpcError }

export type ArcoMcpReply = { status: number; body: unknown }

function toolError(text: string): Record<string, unknown> {
  return { content: [{ type: 'text', text }], isError: true }
}

function toolResult(structured: Record<string, unknown>): Record<string, unknown> {
  return {
    content: [{ type: 'text', text: JSON.stringify(structured) }],
    structuredContent: structured
  }
}

export function createArcoMcpServer(options: {
  dispatch: ArcoToolDispatch
  version: () => string
}) {
  async function callTool(params: Record<string, unknown> | undefined, caller: string | null) {
    const tool = findArcoTool(params?.name)
    if (!tool) {
      return { error: { code: -32602, message: `Unknown tool: ${String(params?.name)}` } }
    }
    const args = params?.arguments ?? {}
    const problem = validateArcoToolArgs(tool, args)
    if (problem) {
      return { result: toolError(`${tool.name}: ${problem}`) }
    }
    const given = args as Record<string, unknown>
    if ('run' in tool) {
      const ran = await tool.run(given)
      return {
        result: typeof ran === 'string' ? toolError(`${tool.name}: ${ran}`) : toolResult(ran)
      }
    }
    const payload = { ...tool.payload(given), ...(caller ? { sessionId: caller } : {}) }
    const answer = await options.dispatch(tool.route, payload)
    if (!answer) {
      return { result: toolError('Arco did not answer in time; is the window open?') }
    }
    if (answer.ok === false) {
      return { result: toolError(forTools(answer.message) || 'refused') }
    }
    const structured = tool.result ? tool.result(answer.data, given) : {}
    if (answer.message && answer.message !== 'criada' && answer.message !== 'editada') {
      structured.message = forTools(answer.message)
    }
    return { result: toolResult(structured) }
  }

  async function handleMessage(
    method: unknown,
    params: Record<string, unknown> | undefined,
    caller: string | null
  ): Promise<Outcome> {
    switch (method) {
      case 'initialize': {
        const requested = params?.protocolVersion
        return {
          result: {
            protocolVersion:
              typeof requested === 'string' && SUPPORTED_PROTOCOLS.includes(requested)
                ? requested
                : SUPPORTED_PROTOCOLS[0],
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'arco', title: 'Arco', version: options.version() || '0.0.0' },
            instructions: ARCO_MCP_INSTRUCTIONS
          }
        }
      }
      case 'ping':
        return { result: {} }
      case 'tools/list':
        return { result: { tools: listArcoTools().map(arcoToolSchema) } }
      case 'tools/call':
        return callTool(params, caller)
      default:
        return { error: { code: -32601, message: `Method not found: ${String(method)}` } }
    }
  }

  /** One `POST /mcp`; a null body is a bare 202 (a notification or a response). */
  async function handlePost(raw: string, caller: string | null): Promise<ArcoMcpReply> {
    let message: unknown
    try {
      message = JSON.parse(raw)
    } catch {
      const error = { code: -32700, message: 'Parse error' }
      return { status: 400, body: { jsonrpc: '2.0', id: null, error } }
    }
    const record = message as Record<string, unknown> | null
    if (
      !record ||
      typeof record !== 'object' ||
      Array.isArray(record) ||
      record.jsonrpc !== '2.0'
    ) {
      const error = { code: -32600, message: 'Invalid Request' }
      return { status: 400, body: { jsonrpc: '2.0', id: null, error } }
    }
    if (record.id === undefined || record.method === undefined) {
      return { status: 202, body: null }
    }
    let outcome: Outcome
    try {
      const params = record.params as Record<string, unknown> | undefined
      outcome = await handleMessage(record.method, params, caller)
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error)
      outcome = { error: { code: -32603, message: text.slice(0, 200) } }
    }
    return {
      status: 200,
      body:
        'error' in outcome
          ? { jsonrpc: '2.0', id: record.id, error: outcome.error }
          : { jsonrpc: '2.0', id: record.id, result: outcome.result }
    }
  }

  return { handlePost }
}
