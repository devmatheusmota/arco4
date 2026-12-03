// Skills and agents parse these strings and shapes; they are the Arco 3 contract, byte for byte.
import { expect, it } from 'vitest'
import { formatSessionTable } from './cli/arco-cli-format'
import { createArcoMcpServer } from './mcp/arco-mcp-server'
import { registerArcoTools } from './mcp/arco-mcp-tool'
import { withSenderLine } from './sessions/arco-session-send'
import { ARCO_SESSION_TOOLS } from './sessions/arco-session-tools'

it('puts the sender line where Arco 3 put it', () => {
  expect(withSenderLine('oi', 'pa-1004', 'claude')).toBe(
    '[de pa-1004 · responda com session_send para pa-1004] oi'
  )
  expect(withSenderLine('a\nb', 'pa-1004', 'codex')).toBe(
    '[de pa-1004 · responda com session_send para pa-1004]\na\nb'
  )
  expect(withSenderLine('ls', 'pa-1004', 'shell')).toBe(
    '[de pa-1004 · responda com: arco session send pa-1004 <texto>] ls'
  )
  expect(withSenderLine('oi', null, 'claude')).toBe('oi')
})

it('prints the session table with the caller marked', () => {
  const table = formatSessionTable([
    {
      ref: 'pa-1004',
      group: 'teste p1',
      agent: 'claude',
      status: 'waiting',
      project: 'p1',
      name: 'alfa'
    },
    {
      ref: 'pa-1005',
      group: 'teste p1',
      agent: 'claude',
      status: 'working',
      project: 'p1',
      name: 'beta',
      current: true,
      worktree: 'frente-wt'
    }
  ])
  expect(table).toBe(
    '  pa-1004  teste p1  claude  waiting  p1  alfa\n' +
      '* pa-1005  teste p1  claude  working  p1  beta  [frente-wt]\n'
  )
})

it('answers tools/call with the contract shapes for results, refusals and bad arguments', async () => {
  registerArcoTools(ARCO_SESSION_TOOLS)
  const routes: Record<string, unknown>[] = []
  const server = createArcoMcpServer({
    version: () => '4.0.0',
    dispatch: async (route, payload) => {
      routes.push({ route, ...payload })
      return route === 'session/send'
        ? { ok: false, message: 'O pane pa-1005 não está rodando. Abra-o no app e mande de novo.' }
        : { ok: true, data: { sessions: [{ ref: 'pa-1004' }] } }
    }
  })
  const call = async (name: string, args: Record<string, unknown>) =>
    (
      await server.handlePost(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: { name, arguments: args }
        }),
        'tab:leaf'
      )
    ).body

  expect(await call('session_list', {})).toEqual({
    jsonrpc: '2.0',
    id: 7,
    result: {
      content: [{ type: 'text', text: '{"sessions":[{"ref":"pa-1004"}]}' }],
      structuredContent: { sessions: [{ ref: 'pa-1004' }] }
    }
  })
  expect(routes[0]).toEqual({ route: 'session/list', sessionId: 'tab:leaf' })
  expect(await call('session_send', { target: 'pa-1005', text: 'oi' })).toEqual({
    jsonrpc: '2.0',
    id: 7,
    result: {
      content: [
        { type: 'text', text: 'O pane pa-1005 não está rodando. Abra-o no app e mande de novo.' }
      ],
      isError: true
    }
  })
  expect(await call('session_send', { target: 'pa-1005' })).toEqual({
    jsonrpc: '2.0',
    id: 7,
    result: {
      content: [{ type: 'text', text: 'session_send: missing required argument "text"' }],
      isError: true
    }
  })
})
