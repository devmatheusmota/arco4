// The routes MCP tools and the CLI share (`/cli/<route>`). A feature adds its routes by registering a
// module; the listener and the MCP server never change for it.

/** Who is calling: the pane's ARCO_SESSION_ID (its paneKey) and, from the CLI, its directory. */
export type ArcoCaller = { sessionId: string | null; cwd: string | null }

/** `ok: false` is a refusal; `message` is shown to the caller as written. */
export type ArcoAnswer = { ok: boolean; message?: string; data?: unknown }

export type ArcoRoute = (
  payload: Record<string, unknown>,
  caller: ArcoCaller
) => Promise<ArcoAnswer>

const routes = new Map<string, ArcoRoute>()

export function registerArcoRoutes(entries: Readonly<Record<string, ArcoRoute>>): void {
  for (const [name, route] of Object.entries(entries)) {
    routes.set(name, route)
  }
}

export function findArcoRoute(name: string): ArcoRoute | undefined {
  return routes.get(name)
}

export function refuse(message: string): ArcoAnswer {
  return { ok: false, message }
}

/** A refusal raised deep in a route; the listener answers it as `{ok: false, message}`. */
export class ArcoRefusal extends Error {}

export async function runArcoRoute(
  name: string,
  payload: Record<string, unknown>,
  caller: ArcoCaller
): Promise<ArcoAnswer | null> {
  const route = routes.get(name)
  if (!route) {
    return null
  }
  try {
    return await route(payload, caller)
  } catch (error) {
    if (error instanceof ArcoRefusal) {
      return refuse(error.message)
    }
    console.error(`[arco] route ${name} failed`, error)
    return refuse(error instanceof Error ? error.message : String(error))
  }
}
