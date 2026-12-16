import type { TodoItem } from '../../../../shared/arco-board/task-types'
import { arcoAdoLinks } from './arco-board-ado-links'
import { arcoDisplayTitle } from './arco-board-list-model'

/** First message of a contest session: what he disputes, where to check it, and how to answer. */
export function arcoContestPrompt(
  todo: Pick<TodoItem, 'id' | 'title' | 'adoRef'>,
  reason: string,
  stage: string,
  since: string,
  prints: readonly string[]
): string {
  const id = todo.id.slice(0, 8)
  const said = reason.trim()
  return [
    `Contesto a tarefa ${id} do Arco: "${arcoDisplayTitle(todo.title)}", em "${stage}" desde ${since}.`,
    said ? `O que eu acho: ${said}` : 'Não sei se ela está certa.',
    ...(prints.length > 0
      ? [
          'Anexei prints do que vi. Abra cada um antes de concluir:',
          ...prints.map((path) => `- ${path}`)
        ]
      : []),
    ...arcoAdoLinks(todo.adoRef).map((link) => `${link.label}: ${link.url}`),
    '',
    'Confira se ela deveria existir, se a vez é minha e se a etapa bate com a realidade:',
    `1. Leia a tarefa (orca todo show ${id}). A nota pode estar velha: ela diz onde olhar, não o que é verdade.`,
    '2. Veja o estado de agora na fonte: no PR, meu voto, as threads e o que o autor fez depois; no card, o estado e o dono; no Teams, a conversa citada na nota até o fim; no resto, o git e a frente.',
    '3. Procure outra tarefa do mesmo PR, card ou assunto, inclusive as feitas (orca todo list --json).',
    '4. Descubra por que ela está aqui: quem criou ou moveu e por qual regra. As rodadas do sync ficam em ~/.cache/board/runs, e as regras, em ~/.claude/scripts/board.',
    '',
    'Pare de procurar quando a evidência decidir: a dúvida é a tarefa, não o código, o deploy nem o que falta no trabalho.',
    'Responda em até dez linhas. Na primeira frase, se ela está certa ou errada e por quê, com a evidência; depois, por que ela está no quadro.',
    `Errada: corrija no Arco (orca todo edit ${id}, regras em ~/.claude/arco-todo.md). Certa: não mude a etapa.`,
    'Nos dois casos, grave o resultado com --append-notes "Contestada em <dd/mm hh:mm>: <certa ou errada>, <porquê em uma frase>".',
    'Se o erro veio de uma regra (script, skill ou hook), diga qual e o conserto, sem aplicar.',
    'No Azure DevOps e no Teams, só leitura: nada de voto, comentário ou mensagem.'
  ].join('\n')
}
