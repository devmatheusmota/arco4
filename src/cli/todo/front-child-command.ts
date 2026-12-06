// `orca front child "<título>" [--preset <nome>] [--project] [--skill] [--brief|--brief-file] [--kind]
// [--agent]`: a child task of this front's task, opened in a front of its own. `orca front presets`
// lists the saved presets and the file they live in.
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { getOptionalStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { boardCaller } from './todo-command'

type ChildAnswer =
  | { ok: true; message: string; data: { todoId: string; worktreeId: string; paneKey: string } }
  | { ok: false; message: string }

type PresetsAnswer = {
  presets: { name: string; project?: string; skill?: string; kind?: string; agent?: string }[]
  file: string
}

function localOnly(remote: boolean, command: string): void {
  if (remote) {
    throw new RuntimeClientError(
      'invalid_argument',
      `${command} abre frentes do Arco desta máquina; rode sem host remoto.`
    )
  }
}

export const FRONT_CHILD_HANDLERS: Record<string, CommandHandler> = {
  'front child': async ({ flags, client, json }) => {
    localOnly(client.isRemote, 'orca front child')
    const briefFile = getOptionalStringFlag(flags, 'brief-file')
    const brief = briefFile
      ? await readFile(
          resolve(process.cwd(), briefFile.trim().replace(/^~(?=$|\/)/, homedir())),
          'utf8'
        )
      : getOptionalStringFlag(flags, 'brief')
    const pick = (name: string) => getOptionalStringFlag(flags, name)
    const params = Object.fromEntries(
      Object.entries({
        title: pick('title'),
        preset: pick('preset'),
        project: pick('project'),
        skill: pick('skill'),
        brief,
        kind: pick('kind'),
        agent: pick('agent')
      }).filter(([, value]) => value !== undefined)
    )
    const response = await client.call<ChildAnswer>(
      'board.openChildFront',
      { ...params, caller: boardCaller() },
      { timeoutMs: 240_000 }
    )
    const answer = response.result
    if (!answer.ok) {
      throw new RuntimeClientError('invalid_argument', answer.message)
    }
    printResult({ ...response, result: answer }, json, (value) => value.message)
  },
  'front presets': async ({ client, json }) => {
    localOnly(client.isRemote, 'orca front presets')
    const response = await client.call<PresetsAnswer>('board.frontPresets', {})
    printResult(response, json, ({ presets, file }) =>
      presets.length === 0
        ? `nenhum modelo salvo; crie em ${file}`
        : [
            ...presets.map((preset) =>
              [
                preset.name,
                preset.project && `projeto ${preset.project}`,
                preset.skill && `/${preset.skill}`,
                preset.kind && `tipo ${preset.kind}`,
                preset.agent
              ]
                .filter(Boolean)
                .join(' · ')
            ),
            `(${file})`
          ].join('\n')
    )
  }
}
