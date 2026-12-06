// `orca front child`: a front opened from another, for a task tied to the mother's. A preset fills
// the project, skill, brief, kind and agent; the flags typed win over it.
import { ARCO_BOARD_FRONT_AGENTS, type ArcoBoardFrontAgent } from './arco-board-ipc-types'
import { isJsonRecord } from './json-record'

export type FrontPreset = {
  name: string
  project?: string
  skill?: string
  brief?: string
  kind?: string
  agent?: ArcoBoardFrontAgent
}

export type ChildFrontParams = {
  title?: string
  preset?: string
  project?: string
  skill?: string
  brief?: string
  kind?: string
  agent?: string
}

export type ChildFrontPlan = {
  title: string
  project: string | null
  skill: string | null
  brief: string | null
  kind: string | null
  agent: ArcoBoardFrontAgent
}

const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,39}$/u

function value(raw: unknown, max = 4000): string | undefined {
  return typeof raw === 'string' && raw.trim() && raw.length <= max ? raw.trim() : undefined
}

function agentOf(raw: unknown): ArcoBoardFrontAgent | undefined {
  return ARCO_BOARD_FRONT_AGENTS.find((agent) => agent === raw)
}

/** `<board>/front-presets.json`: a list of presets; an entry without a usable name is skipped. */
export function parseFrontPresets(raw: unknown): FrontPreset[] {
  const list = Array.isArray(raw)
    ? raw
    : isJsonRecord(raw) && Array.isArray(raw.presets)
      ? raw.presets
      : []
  return list.filter(isJsonRecord).flatMap((entry) => {
    const name = value(entry.name, 40)
    if (!name || !NAME.test(name)) {
      return []
    }
    const preset: FrontPreset = { name }
    const project = value(entry.project, 200)
    const skill = value(entry.skill, 80)?.replace(/^\//, '')
    const brief = value(entry.brief)
    const kind = value(entry.kind, 40)
    const agent = agentOf(entry.agent)
    return [
      {
        ...preset,
        ...(project ? { project } : {}),
        ...(skill ? { skill } : {}),
        ...(brief ? { brief } : {}),
        ...(kind ? { kind } : {}),
        ...(agent ? { agent } : {})
      }
    ]
  })
}

export function planChildFront(
  params: ChildFrontParams,
  presets: readonly FrontPreset[]
): ChildFrontPlan | { error: string } {
  const title = value(params.title, 200)
  if (!title) {
    return { error: 'informe o título da tarefa filha' }
  }
  const wanted = value(params.preset, 40)
  const preset = wanted
    ? presets.find((entry) => entry.name.toLowerCase() === wanted.toLowerCase())
    : undefined
  if (wanted && !preset) {
    const names = presets.map((entry) => entry.name).join(', ')
    return {
      error: `modelo desconhecido: ${wanted}${names ? ` (modelos: ${names})` : ' (nenhum modelo salvo)'}`
    }
  }
  const agentInput = value(params.agent, 20)
  const agent = agentInput ? agentOf(agentInput) : (preset?.agent ?? 'claude')
  if (!agent) {
    return {
      error: `agente desconhecido: ${agentInput} (use: ${ARCO_BOARD_FRONT_AGENTS.join(' | ')})`
    }
  }
  return {
    title,
    project: value(params.project, 200) ?? preset?.project ?? null,
    skill: (value(params.skill, 80) ?? preset?.skill)?.replace(/^\//, '') ?? null,
    brief: value(params.brief) ?? preset?.brief ?? null,
    kind: value(params.kind, 40) ?? preset?.kind ?? null,
    agent
  }
}

/** The child's first prompt: the skill (with the brief as its arguments), then whose child it is
 *  and how to reach the mother when it delivers or gets stuck. */
export function childFrontPrompt(input: {
  skill: string | null
  brief: string | null
  mother: { id: string; title: string }
  motherHandle: string | null
  childId: string
}): string {
  const head = input.skill
    ? `/${input.skill}${input.brief ? ` ${input.brief}` : ''}`
    : (input.brief ?? '')
  const context = [
    `Frente filha da tarefa ${input.mother.id.slice(0, 8)} "${input.mother.title}" no Arco; a tarefa desta frente é ${input.childId.slice(0, 8)} (orca todo current).`,
    input.motherHandle
      ? `Ao entregar, ou se travar numa decisão, avise a frente mãe: orca orchestration send --to ${input.motherHandle} --subject <assunto> --body <texto>.`
      : 'Ao entregar, deixe o estado na nota da sua tarefa (skill handoff).'
  ].join('\n')
  return head ? `${head}\n\n${context}` : context
}
