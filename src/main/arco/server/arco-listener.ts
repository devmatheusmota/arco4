// One HTTP listener on 127.0.0.1 for both the MCP server (POST /mcp) and the CLI (POST /cli/<route>),
// guarded by a token. The port and token are kept in a 0600 file and reused on the next start, so
// agents that outlive a restart (daemon-held terminals) keep reaching the server their config names.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { createArcoMcpServer } from '../mcp/arco-mcp-server'
import { runArcoRoute } from './arco-routes'
import { parseJsonRecord, stringField } from '../arco-json'
import { arcoEndpointFile, arcoVersion, setArcoEndpoint, type ArcoEndpoint } from '../arco-state'

const MAX_BODY_BYTES = 2 * 1024 * 1024

type SavedEndpoint = { port: number | null; token: string | null }

async function readSaved(file: string): Promise<SavedEndpoint> {
  const saved = parseJsonRecord(await readFile(file, 'utf8').catch(() => ''))
  const port = saved?.port
  return { port: typeof port === 'number' ? port : null, token: stringField(saved, 'token') }
}

async function writeEndpointFile(file: string, endpoint: ArcoEndpoint): Promise<void> {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 })
  const temp = `${file}.${process.pid}.tmp`
  const body = { ...endpoint, pid: process.pid, version: arcoVersion() }
  await writeFile(temp, `${JSON.stringify(body)}\n`, { mode: 0o600 })
  await rename(temp, file)
}

function header(request: IncomingMessage, name: string): string {
  const value = request.headers[name]
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? ''
}

type ExtraHeaders = Readonly<Record<string, string>>

function send(
  response: ServerResponse,
  status: number,
  body: unknown,
  extra: ExtraHeaders = {}
): void {
  if (body === null) {
    response.writeHead(status, extra)
    response.end()
    return
  }
  response.writeHead(status, { 'Content-Type': 'application/json', ...extra })
  response.end(JSON.stringify(body))
}

function readBody(request: IncomingMessage): Promise<string | null> {
  return new Promise((resolve) => {
    let size = 0
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        resolve(null)
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', () => resolve(null))
  })
}

async function handleCli(route: string, raw: string, sessionHeader: string) {
  const payload = raw.trim() ? parseJsonRecord(raw) : {}
  if (!payload) {
    return { status: 400, body: { ok: false, message: 'payload deve ser JSON' } }
  }
  const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId : sessionHeader
  const cwd =
    typeof payload.sessionCwd === 'string'
      ? payload.sessionCwd
      : typeof payload.cwd === 'string'
        ? payload.cwd
        : null
  const answer = await runArcoRoute(route, payload, { sessionId: sessionId || null, cwd })
  if (!answer) {
    return { status: 404, body: { ok: false, message: `rota /cli/${route} desconhecida` } }
  }
  return { status: answer.ok ? 200 : 422, body: answer }
}

export async function startArcoListener(): Promise<Server | null> {
  const file = arcoEndpointFile()
  if (!file) {
    return null
  }
  const saved = await readSaved(file)
  const token =
    saved.token !== null && /^[0-9a-f]{32}$/.test(saved.token)
      ? saved.token
      : randomBytes(16).toString('hex')
  const mcp = createArcoMcpServer({
    dispatch: (route, payload) =>
      runArcoRoute(route, payload, {
        sessionId: typeof payload.sessionId === 'string' ? payload.sessionId : null,
        cwd: null
      }),
    version: arcoVersion
  })

  const server = createServer((request, response) => {
    void (async () => {
      if (header(request, 'x-arco-token') !== token) {
        send(response, 403, { ok: false, message: 'forbidden' })
        return
      }
      const path = (request.url ?? '/').split('?')[0]!
      if (path === '/version') {
        send(response, 200, { ok: true, version: arcoVersion() })
        return
      }
      if (path === '/mcp') {
        if (request.method !== 'POST') {
          send(response, 405, null, { Allow: 'POST' })
          return
        }
        const raw = await readBody(request)
        const reply = await mcp.handlePost(raw ?? '', header(request, 'x-arco-session') || null)
        send(response, reply.status, reply.body)
        return
      }
      if (path.startsWith('/cli/') && request.method === 'POST') {
        const raw = await readBody(request)
        const reply = await handleCli(path.slice(5), raw ?? '', header(request, 'x-arco-session'))
        send(response, reply.status, reply.body)
        return
      }
      send(response, 404, { ok: false, message: `rota ${path} desconhecida` })
    })().catch((error: unknown) => {
      console.error('[arco] listener request failed', error)
      if (!response.headersSent) {
        send(response, 500, { ok: false, message: 'erro interno' })
      }
    })
  })

  const listenOn = (port: number): Promise<number> =>
    new Promise((resolve, reject) => {
      const onError = (error: Error): void => reject(error)
      server.once('error', onError)
      server.listen(port, '127.0.0.1', () => {
        server.off('error', onError)
        const address = server.address()
        resolve(typeof address === 'object' && address ? address.port : port)
      })
    })
  let port: number
  try {
    port = await listenOn(saved.port ?? 0)
  } catch {
    port = await listenOn(0)
  }
  const endpoint = { url: `http://127.0.0.1:${port}`, token, port }
  await writeEndpointFile(file, endpoint)
  setArcoEndpoint(endpoint)
  return server
}
