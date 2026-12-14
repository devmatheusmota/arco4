// `orca todo` help, one section per subcommand: `orca todo <sub> --help` prints its own, and a
// mistyped argument answers with the usage of the subcommand it was meant for.
import { todoKindTable } from './todo-cli-format'

export type TodoUsageTopic =
  | 'list'
  | 'show'
  | 'current'
  | 'link'
  | 'add'
  | 'edit'
  | 'status'
  | 'delete'
  | 'project'
  | 'ask'
  | 'notify'
  | 'plan'

const STEP_AND_WAIT = `      --step <texto>          o proximo passo dele, com verbo ("rodar /research
                              24522"); a linha da tela Hoje abre com ele
      --due <AAAA-MM-DD>      prazo; no dia ou vencido, a tarefa vai para Agora
      --wait-answer           espera a resposta de uma pergunta ou pedido dele
                              (pede --person): so isso vira Cobrar, depois de 3
                              dias uteis ou do --follow-up
      --wait-item <ref>       espera outro item: tarefa do quadro, #id ou !id do
                              Azure DevOps. Sai do dia; volta sozinha quando a
                              tarefa do quadro fecha (o ADO, o sync confere)
      --wait-event <texto>    espera algo de fora ("tag PAUSADO sair do #24532").
                              Sai do dia ate alguem tirar a espera`

const SECTIONS: Record<TodoUsageTopic, string> = {
  list: `  orca todo list [--json] [--kind <tipo>] [--status <status>] [--project <nome|id>]
      lista as tarefas; sem --json sai em tabela com id curto
      --kind <tipo>           so as tarefas desse tipo (tipos e etapas no fim)
      --status <status>       so as tarefas nesse status
      --project <nome|id>     so as tarefas desse projeto; um projeto que nao
                              existe falha (orca todo project list)`,
  show: `  orca todo show <ref> [--json]   mostra uma tarefa inteira: notas, tags, card do ADO`,
  current: `  orca todo current [--json]      a tarefa desta frente (a worktree deste terminal;
                                  na pasta do projeto, a aba)`,
  link: `  orca todo link <ref> [--force] [--json]
      liga a tarefa a esta frente; o PR do Azure DevOps da tarefa vai para o card
      da frente. Na pasta do projeto a frente e a aba, e o card da pasta fica sem
      a tarefa. --force tira a tarefa de outra frente aberta
  orca worktree create --name <nome> --agent claude --prompt <texto> --todo <ref>
      abre uma frente nova ja ligada a tarefa`,
  add: `  orca todo add <titulo> [--project <nome|none>] [--tag <tag>]... [--kind <tipo>]
                    [--status <status>] [--priority <nivel>] [--notes <texto>]
                    [--ado <url|id>] [--session <frente|current>]
                    [--person <nome>] [--follow-up <AAAA-MM-DD>]
                    [--step <texto>] [--due <AAAA-MM-DD>]
                    [--wait-answer | --wait-item <ref> | --wait-event <texto>]
  orca todo <titulo> [opcoes]     atalho de "add", so para titulo com mais de uma palavra
      --project <nome|id>     projeto da tarefa; sem isso, o do diretorio atual.
                              Um projeto que nao existe falha em vez de cair no
                              projeto do diretorio: confira com orca todo project list
      --project none          tarefa sem projeto (PDI, conversa, o que nao mora
                              num repositorio)
      --kind review           uma tarefa por PR: se o PR ja tem uma, aberta ou
                              feita, falha e diz qual e
      --person <nome>         com quem a tarefa espera, ou a quem voce deve quando
                              a vez e sua
      --follow-up <AAAA-MM-DD>  numa etapa de espera, quando cobrar a pessoa (no
                              lugar dos 3 dias uteis); em paused, o dia em que a
                              tarefa volta para o dia. Nas outras etapas da sua
                              vez, e data passada, falha
${STEP_AND_WAIT}`,
  edit: `  orca todo edit <ref> [opcoes]   edita uma tarefa existente
      --title <texto>         novo titulo
      --tag <tag>...          substitui as tags
      --add-tag <tag>...      acrescenta tags
      --remove-tag <tag>...   remove tags
      --kind <tipo>           muda o tipo; status que o tipo novo nao tem vai
                              para a primeira etapa dele
      --status <status>       uma etapa do tipo da tarefa
      --priority <nivel>      high | normal | low
      --notes <texto>         substitui as notas
      --append-notes <texto>  adiciona ao final das notas, separadas por linha em branco
      --project <nome>        move a tarefa de projeto; none tira o projeto
      --person <nome>         com quem a tarefa espera, ou a quem voce deve
      --clear-person          tira a pessoa
      --follow-up <AAAA-MM-DD>  numa etapa de espera, quando cobrar (no lugar dos 3
                              dias uteis); em paused, o dia em que volta para Pode
                              atacar. Nas outras etapas da sua vez, falha. Mudar
                              de etapa derruba a data, salvo de espera para espera
      --clear-follow-up       tira a data de cobrar ou de volta
${STEP_AND_WAIT}
      --clear-step | --clear-due | --clear-wait   tira o passo, o prazo ou a espera
      --ado <url|id>          liga a um work item ou PR do Azure DevOps
      --clear-ado             remove a ligacao com o Azure DevOps
      --session <frente|current>  amarra a tarefa a uma frente (id, nome ou branch
                              da worktree, ou os 8 primeiros caracteres do id
                              da aba numa pasta de projeto, como a referencia
                              da frente no app copia); current e a deste terminal
      --clear-session         solta a tarefa da frente
      --force                 troca a frente mesmo com outra ja amarrada`,
  status: `  orca todo status <ref> <status>   atalho para --status`,
  delete: `  orca todo delete <ref> [--yes]    apaga a tarefa; --yes dispensa a confirmacao`,
  ask: `  orca todo ask --action <acao> --to <destino> (--text <texto> | --text-file <arquivo>) [--copy [--html-file <arquivo>]] [--json]
      pede o ok dele antes de uma acao para fora (mensagem no Teams, comentario
      no ADO, merge): o texto exato, para onde vai e o que faz. O pedido entra na
      fila "Precisa de mim" do board e no rodape desta frente; a resposta (aprovado,
      aprovado com o texto editado por ele, ou recusado) chega a esta sessao pela
      caixa de mensagens do Orca: leia com orca orchestration check
      --copy                  o card ganha "Copiar": o clique copia o texto para o
                              clipboard dele, e a resposta "copiar" diz para nao enviar
      --html-file <arquivo>   com --copy: a versao formatada (HTML do Teams), que vai
                              para o clipboard junto com o texto
  orca todo ask list [--json]      os pedidos desta frente que esperam resposta
  orca todo ask cancel <id>        retira um pedido que nao vale mais`,
  plan: `  orca todo plan [<ref>...] [--add | --remove | --clear] [--json]
      o dia que a morning montou: so essas tarefas aparecem em Seus passos, e o
      resto do que e dele fica em Depois. Sem plano, entram as 5 primeiras
      <ref>...                monta o dia de hoje com estas tarefas (troca o plano)
      --add <ref>...          poe no dia
      --remove <ref>...       tira do dia
      --clear                 desfaz o plano de hoje
      sem argumento, mostra o dia`,
  notify: `  orca todo notify <texto> [--title <titulo>] [--json]
      avisa ele no desktop, mesmo com as notificacoes desta frente silenciadas:
      para automacao que so fala quando entra algo (o sync agendado). O titulo
      padrao e a tarefa desta frente; clicar no aviso traz o app`,
  project: `  orca todo project list [--json]
      os projetos do quadro: id curto, nome e diretorio, e [trabalho] nos de
      trabalho. * marca o projeto que recebe o que for criado neste
      diretorio sem --project
  orca todo project add [<nome>] --cwd <dir> [--area <work|personal>] [--json]
      cadastra um projeto; sem nome, usa o nome da pasta; sem --area, personal
  orca todo project edit <projeto> --area <work|personal> [--json]
      muda o lado do projeto na chave Trabalho | Pessoal do quadro. Tarefa
      sem projeto conta como personal`
}

/** The topics whose flags take a kind or a status: their help ends with the kinds table. */
const TAKES_KIND_OR_STATUS = new Set<TodoUsageTopic>(['list', 'add', 'edit', 'status'])

const KINDS = () => `  tipos e etapas
      cada tipo (--kind) tem as etapas dele; paused e done valem em todos.
      todo, in-progress e review funcionam em qualquer tipo: primeira etapa,
      inicio e entrega daquele tipo
${todoKindTable()}`

const TOPIC_OF: Record<string, TodoUsageTopic> = {
  list: 'list',
  ls: 'list',
  show: 'show',
  get: 'show',
  view: 'show',
  info: 'show',
  current: 'current',
  link: 'link',
  add: 'add',
  new: 'add',
  create: 'add',
  edit: 'edit',
  status: 'status',
  delete: 'delete',
  del: 'delete',
  rm: 'delete',
  remove: 'delete',
  project: 'project',
  projects: 'project',
  ask: 'ask',
  notify: 'notify',
  plan: 'plan'
}

export function todoUsageTopic(word: string | undefined): TodoUsageTopic | null {
  return word ? (TOPIC_OF[word.toLowerCase()] ?? null) : null
}

/** One subcommand's section, with the kinds table where its flags name kinds or statuses. */
export function todoUsage(topic: TodoUsageTopic): string {
  return TAKES_KIND_OR_STATUS.has(topic) ? `${SECTIONS[topic]}\n\n${KINDS()}` : SECTIONS[topic]
}

/** `orca todo --help`: Arco 3's `arco todo` USAGE, with the front verbs and the projects. */
export function todoCliHelp(): string {
  return `orca todo: o quadro de tarefas do Arco\n\n${[...Object.values(SECTIONS), KINDS()].join('\n\n')}\n`
}

/** `orca todo [<sub>] --help` and `orca todo help [<sub>]`: the subcommand's own, else all. */
export function todoHelpFor(word: string | undefined): string {
  const topic = todoUsageTopic(word)
  return topic ? `${todoUsage(topic)}\n` : todoCliHelp()
}

export const isHelpFlag = (arg: string): boolean => arg === '--help' || arg === '-h'

/** A mistyped argument: the message, then how the subcommand is written. */
export function todoUsageError(topic: TodoUsageTopic, message: string): Error {
  return new Error(`${message}\n\nuso:\n${todoUsage(topic)}`)
}
