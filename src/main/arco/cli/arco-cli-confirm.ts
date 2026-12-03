// A yes/no question on the terminal; without one, the command asks for --yes instead of guessing.
import { createInterface } from 'node:readline'
import { ArcoCliError } from './arco-cli-client'

export async function confirmOnTty(command: string, question: string): Promise<boolean> {
  if (!process.stdin.isTTY) {
    throw new ArcoCliError(`${command}: sem terminal interativo, use --yes para confirmar`)
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await new Promise<string>((done) => rl.question(question, done))
  rl.close()
  return /^(s|sim|y|yes)$/i.test(answer.trim())
}
