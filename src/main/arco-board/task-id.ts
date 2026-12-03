import { randomBytes } from 'node:crypto'

// nanoid's url alphabet: Arco 3 ids are 21 of these, and the short id is the first 8.
const ALPHABET = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict'
const ID_LENGTH = 21
export const SHORT_ID_LENGTH = 8

function randomId(): string {
  const bytes = randomBytes(ID_LENGTH)
  let id = ''
  for (let index = 0; index < ID_LENGTH; index += 1) {
    id += ALPHABET[bytes[index] & 63]
  }
  return id
}

/** A new task id whose short id no other task already answers to. */
export function createTaskId(taken: (shortId: string) => boolean): string {
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const id = randomId()
    if (!taken(id.slice(0, SHORT_ID_LENGTH))) {
      return id
    }
  }
  return randomId()
}
