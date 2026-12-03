// The shape of an arco MCP tool and the registry feature modules add theirs to. A tool either names
// a `/cli/*` route (shared with the CLI) or runs in main by itself.
import type { ArcoAnswer } from '../server/arco-routes'

export type ArcoToolProperty = {
  type: 'string' | 'boolean' | 'array'
  description: string
  minLength?: number
  maxLength?: number
  enum?: readonly string[]
  items?: { type: 'string' }
}

export type ArcoToolArgs = Record<string, unknown>

export type ArcoTool = {
  name: string
  description: string
  properties: Readonly<Record<string, ArcoToolProperty>>
  required?: readonly string[]
  /** Refused unless one of these is given (an edit with nothing to change). */
  atLeastOneOf?: readonly string[]
  readOnly?: boolean
  destructive?: boolean
  openWorld?: boolean
} & (
  | {
      route: string
      payload: (args: ArcoToolArgs) => Record<string, unknown>
      /** The structured result from the route's data; `{}` when left out. */
      result?: (data: unknown, args: ArcoToolArgs) => Record<string, unknown>
    }
  | {
      /** Runs in main without a route; a string is a refusal shown as `<tool>: <text>`. */
      run: (args: ArcoToolArgs) => Promise<Record<string, unknown> | string>
    }
)

export type ArcoToolDispatch = (
  route: string,
  payload: Record<string, unknown>
) => Promise<ArcoAnswer | null>

const tools = new Map<string, ArcoTool>()

export function registerArcoTools(entries: readonly ArcoTool[]): void {
  for (const tool of entries) {
    tools.set(tool.name, tool)
  }
}

export function findArcoTool(name: unknown): ArcoTool | undefined {
  return typeof name === 'string' ? tools.get(name) : undefined
}

export function listArcoTools(): ArcoTool[] {
  return [...tools.values()]
}

export function arcoToolSchema(tool: ArcoTool): Record<string, unknown> {
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: {
      type: 'object',
      properties: tool.properties,
      ...(tool.required ? { required: tool.required } : {}),
      additionalProperties: false
    },
    annotations: {
      readOnlyHint: Boolean(tool.readOnly),
      destructiveHint: Boolean(tool.destructive),
      openWorldHint: Boolean(tool.openWorld)
    }
  }
}

/** Arguments the schema does not allow are refused, never coerced; null when they pass. */
export function validateArcoToolArgs(tool: ArcoTool, args: unknown): string | null {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    return 'arguments must be an object'
  }
  const given = args as ArcoToolArgs
  const accepted = Object.keys(tool.properties)
  for (const key of Object.keys(given)) {
    if (!Object.hasOwn(tool.properties, key)) {
      return `unknown argument "${key}" (accepted: ${accepted.join(', ') || 'none'})`
    }
  }
  for (const key of tool.required ?? []) {
    if (given[key] === undefined) {
      return `missing required argument "${key}"`
    }
  }
  for (const [key, value] of Object.entries(given)) {
    const problem = propertyProblem(key, tool.properties[key]!, value)
    if (problem) {
      return problem
    }
  }
  if (tool.atLeastOneOf && !tool.atLeastOneOf.some((key) => given[key] !== undefined)) {
    return `nothing to change: pass at least one of ${tool.atLeastOneOf.join(', ')}`
  }
  return null
}

function propertyProblem(key: string, spec: ArcoToolProperty, value: unknown): string | null {
  if (spec.type === 'boolean') {
    return typeof value === 'boolean' ? null : `"${key}" must be true or false`
  }
  if (spec.type === 'array') {
    const ok =
      Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim())
    return ok ? null : `"${key}" must be a list of non-empty strings`
  }
  if (typeof value !== 'string') {
    return `"${key}" must be a string`
  }
  if (spec.minLength && value.trim().length < spec.minLength) {
    return `"${key}" must not be empty`
  }
  if (spec.maxLength && value.length > spec.maxLength) {
    return `"${key}" has ${value.length} characters, past the limit of ${spec.maxLength}; write it to a file and send the path`
  }
  if (spec.enum && !spec.enum.includes(value)) {
    return `"${key}" must be one of: ${spec.enum.join(', ')} (got "${value}")`
  }
  return null
}

/** Refusals are worded for the CLI; flags and commands a tool covers are renamed to its arguments. */
export function forTools(message: string | undefined): string {
  return String(message ?? '')
    .replace(/--yes\b/g, '`confirm: true`')
    .replace(/--force\b/g, '`force: true`')
    .replace(/--clear-session\b/g, '`clearSession: true`')
    .replace(/--session <id>/g, '`session: "<id>"`')
    .replace(/\barco group list\b/g, 'group_list')
    .replace(
      /\barco group close ("[^"]*"|[^\s"]+?)(?=[.,;:]?(?:\s|$))/g,
      (_match, handle: string) => {
        const quoted = handle.startsWith('"') ? handle : `"${handle}"`
        return `group_close with \`target: ${quoted}\``
      }
    )
}
