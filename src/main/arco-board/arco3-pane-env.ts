// Arco 3 marks its panes with ARCO_* variables. An Arco 4 opened from one of them carries that
// pane's identity, and a pane here that inherited it would answer to Arco 3's pane; neither keeps it.
export const ARCO3_PANE_ENV_KEYS = [
  'ARCO_SESSION_ID',
  'ARCO_PANE_ID',
  'ARCO_PTY_ID',
  'ARCO_ENDPOINT_FILE',
  'ARCO_CLI_BIN_DIR',
  'ARCO_MCP_TOKEN',
  'ARCO_HOOKS_SETTINGS_FILE',
  'ARCO_PROJECTS_JSON'
] as const

export function scrubArco3PaneEnv(env: Record<string, string | undefined>): void {
  for (const key of ARCO3_PANE_ENV_KEYS) {
    delete env[key]
  }
}
