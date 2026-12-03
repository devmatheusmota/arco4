// The short pane reference (pa-1234) the arco tools and CLI print and take.

const PANE_REF_RE = /^pa-(\d+)$/i
const BARE_DIGITS_RE = /^\d{4,}$/

export function formatPaneRef(n: number): string {
  return `pa-${n}`
}

/** `pa-3576`, `PA-3576` or bare `3576` (4+ digits) as `pa-3576`; null for anything else. */
export function normalizePaneRef(input: string): string | null {
  const value = input.trim()
  const prefixed = PANE_REF_RE.exec(value)
  if (prefixed) {
    return formatPaneRef(Number(prefixed[1]))
  }
  return BARE_DIGITS_RE.test(value) ? formatPaneRef(Number(value)) : null
}

/** Written with the `pa-` prefix, so a miss names a pane and never falls back to another kind. */
export function isExplicitPaneRef(input: string): boolean {
  return PANE_REF_RE.test(input.trim())
}
