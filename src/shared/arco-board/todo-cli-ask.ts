// `orca todo ask`: a front's agent asks for his ok on an outward action; `list` and `cancel` its asks.
import { isJsonRecord } from './json-record'
import { parseTodoTarget } from './todo-cli-parse'
import type { TodoCliAnswer, TodoCliIo } from './todo-cli-run'
import { todoUsageError } from './todo-cli-usage'

function answerData(answer: TodoCliAnswer): Record<string, unknown> {
  return isJsonRecord(answer.data) ? answer.data : {}
}

export async function runTodoAsk(args: readonly string[], io: TodoCliIo): Promise<void> {
  const [verb, ...rest] = args
  if (verb === 'list' || verb === 'ls') {
    const target = parseTodoTarget('ask list', rest, { flags: ['--json'], words: 0 })
    const listed: unknown = answerData(await io.post('approval/list', {})).requests
    const requests = Array.isArray(listed) ? listed.filter(isJsonRecord) : []
    io.writeOut(
      target.has('--json')
        ? `${JSON.stringify(requests)}\n`
        : requests.length === 0
          ? 'nenhum pedido esperando resposta\n'
          : requests
              .map(
                (r) =>
                  `${String(r.id).slice(0, 8)}  ${String(r.action)}  ->  ${String(r.destination)}\n`
              )
              .join('')
    )
    return
  }
  if (verb === 'cancel') {
    const [ref] = parseTodoTarget('ask cancel', rest).words
    if (!ref) {
      throw todoUsageError('ask', 'orca todo ask cancel: informe o id do pedido')
    }
    const request = answerData(await io.post('approval/withdraw', { ref })).request
    io.writeOut(`retirado  ${isJsonRecord(request) ? String(request.id).slice(0, 8) : ref}\n`)
    return
  }
  const values: Record<string, string> = {}
  let json = false
  let copy = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!
    const flag = {
      '--action': 'action',
      '--to': 'destination',
      '--text': 'text',
      '--text-file': 'file',
      '--html-file': 'htmlFile'
    }[arg]
    if (flag) {
      values[flag] = args[++index] ?? ''
    } else if (arg === '--json') {
      json = true
    } else if (arg === '--copy') {
      copy = true
    } else {
      throw todoUsageError(
        'ask',
        `orca todo ask: ${arg.startsWith('-') ? 'opcao desconhecida' : 'argumento a mais'}: ${arg}`
      )
    }
  }
  if (values.text !== undefined && values.file !== undefined) {
    throw todoUsageError('ask', 'orca todo ask: use --text ou --text-file, nao os dois')
  }
  const text = values.file !== undefined ? await io.readText(values.file) : values.text
  const html = values.htmlFile !== undefined ? await io.readText(values.htmlFile) : undefined
  const answer = await io.post('approval/ask', {
    action: values.action ?? '',
    destination: values.destination ?? '',
    text: text ?? '',
    ...(copy ? { copy: true } : {}),
    ...(html !== undefined ? { html } : {})
  })
  const request = answerData(answer).request
  const filed = isJsonRecord(request) ? request : {}
  io.writeOut(
    json
      ? `${JSON.stringify(filed)}\n`
      : `pedido ${String(filed.id ?? '').slice(0, 8)} na fila: ${String(filed.action ?? '')} -> ${String(filed.destination ?? '')}\n` +
          'a resposta chega nesta sessao pela caixa de mensagens do Orca (orca orchestration check)\n'
  )
}
