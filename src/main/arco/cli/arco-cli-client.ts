// How the `arco` CLI reaches Arco 4: the endpoint file the app writes (path in ARCO_ENDPOINT_FILE),
// then `POST /cli/<route>` with the token. Plain Node: this runs under ELECTRON_RUN_AS_NODE.
import { readFileSync, writeSync } from 'node:fs'
import { request } from 'node:http'
import { isRecord, parseJsonRecord, stringField } from '../arco-json'

export class ArcoCliError extends Error {}

type Endpoint = { url: string; token: string }
export type ArcoCliAnswer = {
  ok: boolean
  message?: string
  data?: Record<string, unknown>
  version?: string
}

function endpointFile(): string {
  const file = process.env.ARCO_ENDPOINT_FILE?.trim()
  if (!file) {
    throw new ArcoCliError('o app nao esta rodando (sem ARCO_ENDPOINT_FILE)')
  }
  return file
}

function readEndpoint(): Endpoint {
  const file = endpointFile()
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    throw new ArcoCliError(`o app nao esta rodando (sem ${file})`)
  }
  const parsed = parseJsonRecord(text)
  const url = stringField(parsed, 'url')
  const token = stringField(parsed, 'token')
  if (!url || !token) {
    throw new ArcoCliError(`nao consegui ler endpoint/token em ${file}`)
  }
  return { url, token }
}

function answerOf(text: string): ArcoCliAnswer | null {
  const record = parseJsonRecord(text)
  if (!record || typeof record.ok !== 'boolean') {
    return null
  }
  return {
    ok: record.ok,
    ...(typeof record.message === 'string' ? { message: record.message } : {}),
    ...(isRecord(record.data) ? { data: record.data } : {}),
    ...(typeof record.version === 'string' ? { version: record.version } : {})
  }
}

function postJson(
  url: string,
  token: string,
  body: unknown,
  timeoutMs: number
): Promise<{ status: number; body: ArcoCliAnswer | null }> {
  const raw = JSON.stringify(body ?? {})
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(raw),
          'X-Arco-Token': token,
          ...(process.env.ARCO_SESSION_ID ? { 'X-Arco-Session': process.env.ARCO_SESSION_ID } : {})
        },
        timeout: timeoutMs
      },
      (response) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk: Buffer) => chunks.push(chunk))
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          resolve({ status: response.statusCode ?? 0, body: answerOf(text) })
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', reject)
    req.end(raw)
  })
}

export async function post(
  route: string,
  payload: Record<string, unknown> = {}
): Promise<ArcoCliAnswer> {
  const endpoint = readEndpoint()
  let reply: { status: number; body: ArcoCliAnswer | null }
  try {
    reply = await postJson(`${endpoint.url}/cli/${route}`, endpoint.token, payload, 120_000)
  } catch {
    throw new ArcoCliError('falha ao falar com o app')
  }
  if (!reply.body || reply.body.ok === false || reply.status >= 400) {
    throw new ArcoCliError(reply.body?.message || `o app respondeu ${reply.status}`)
  }
  return reply.body
}

/** The open app's version, or null when it does not answer quickly. */
export async function appVersion(): Promise<string | null> {
  try {
    const endpoint = readEndpoint()
    const reply = await postJson(`${endpoint.url}/version`, endpoint.token, {}, 1500)
    return reply.body?.version ?? null
  } catch {
    return null
  }
}

/** The caller's pane and directory, sent with every command that acts on "this" pane. */
export function sessionScope(): Record<string, unknown> {
  const sessionId = process.env.ARCO_SESSION_ID?.trim()
  return { ...(sessionId ? { sessionId } : {}), sessionCwd: process.cwd() }
}

/** Writes all of `text` (a pipe takes 64 KB per write); a closed reader ends quietly. */
export function writeTo(fd: number, text: string): void {
  const buffer = Buffer.from(text, 'utf8')
  let offset = 0
  while (offset < buffer.length) {
    try {
      offset += writeSync(fd, buffer, offset, buffer.length - offset)
    } catch (error) {
      const code = isRecord(error) ? error.code : undefined
      if (code === 'EAGAIN') {
        continue
      }
      if (code === 'EPIPE') {
        return
      }
      throw error
    }
  }
}

export const writeOut = (text: string): void => writeTo(1, text)
export const writeErr = (text: string): void => writeTo(2, text)
