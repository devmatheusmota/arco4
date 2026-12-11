// The data of a board route's answer, whatever shape it came in.
import { isJsonRecord } from './json-record'

export function dataOf(answer: { data?: unknown }): Record<string, unknown> {
  return isJsonRecord(answer.data) ? answer.data : {}
}
