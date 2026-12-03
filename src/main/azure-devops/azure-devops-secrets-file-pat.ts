// Arco 4 opens from its .desktop entry, where nothing the shell exports arrives. When no
// ORCA_AZURE_DEVOPS_TOKEN comes in, the PAT is the one the Azure DevOps MCP already reads from its
// secrets file: that key only, and never put in process.env, so no pane or agent inherits it.
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const SECRETS_FILE = ['.config', 'claude-mcp', 'secrets.env'] as const
const PAT_LINE = /^\s*(?:export\s+)?ADO_MCP_AUTH_TOKEN\s*=(.*)$/

let read: { pat: string | null } | null = null

export function parseSecretsFilePat(text: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    const match = PAT_LINE.exec(line)
    if (match) {
      const value = (match[1] ?? '')
        .trim()
        .replace(/^(["'])(.*)\1$/, '$2')
        .trim()
      return value.length > 0 ? value : null
    }
  }
  return null
}

/** Read once, like an env var: a new PAT takes a restart. */
export function secretsFileAzureDevOpsPat(): string | null {
  if (!read) {
    let pat: string | null = null
    try {
      pat = parseSecretsFilePat(readFileSync(join(homedir(), ...SECRETS_FILE), 'utf8'))
    } catch {
      pat = null
    }
    read = { pat }
  }
  return read.pat
}
