/** A parsed JSON object (not null, not an array): the first check on input read from disk or a pipe. */
export function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
