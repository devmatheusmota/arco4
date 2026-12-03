// Where Arco 4's own files live (inside userData, never Arco 3's paths) and the listener it serves.
// Configured once by main at startup; a process that never configures it (a daemon) adds nothing.
import { join } from 'node:path'

export type ArcoEndpoint = { url: string; token: string; port: number }

let dir: string | null = null
let endpoint: ArcoEndpoint | null = null
let version = '0.0.0'

export function configureArcoState(options: { dir: string; version: string }): void {
  dir = options.dir
  version = options.version
}

export function arcoDir(): string | null {
  return dir
}

export function arcoVersion(): string {
  return version
}

export function setArcoEndpoint(next: ArcoEndpoint | null): void {
  endpoint = next
}

export function arcoEndpoint(): ArcoEndpoint | null {
  return endpoint
}

/** 0600 file with the listener's url and token; panes get its path in ARCO_ENDPOINT_FILE. */
export function arcoEndpointFile(): string | null {
  return dir ? join(dir, 'endpoint.json') : null
}

/** Directory with the `arco` launcher, first on PATH inside Arco 4's panes. */
export function arcoCliBinDir(): string | null {
  return dir ? join(dir, 'bin') : null
}

export function arcoMcpLaunchDir(): string | null {
  return dir ? join(dir, 'mcp-launch') : null
}

let projectsJson: string | null = null

/** The board's Arco 3 format projects.json, exported to panes as ARCO_PROJECTS_JSON. */
export function setArcoProjectsJson(path: string | null): void {
  projectsJson = path
}

export function arcoProjectsJson(): string | null {
  return projectsJson
}

export function arcoPaneRegistryFile(): string | null {
  return dir ? join(dir, 'panes.json') : null
}

/** session_send's messages still waiting for a pane's composer, kept across restarts. */
export function arcoSendQueueFile(): string | null {
  return dir ? join(dir, 'send-queue.json') : null
}

/** The `arco` CLI version: the app's, floored at the Arco 4 line so dev builds pass skill preflights. */
export function arcoCliVersion(appVersion: string): string {
  const major = Number(appVersion.split('.')[0])
  return Number.isFinite(major) && major >= 4 ? appVersion : '4.0.0'
}
