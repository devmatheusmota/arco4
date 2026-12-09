import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { BOARD_ROUTE_NAMES } from '../arco-board/board-route-names'
import { OptionalString } from './rpc-param-primitives'

/** `orca todo ...`: one Arco board route, with the calling front (worktree) and pane. */
export const BoardRoute = lazyZodSchema(() =>
  z.object({
    route: z.enum(BOARD_ROUTE_NAMES),
    params: z.record(z.string(), z.unknown()).optional(),
    caller: z
      .object({
        worktreeId: OptionalString,
        paneKey: OptionalString
      })
      .optional()
  })
)

export type BoardRouteParams = z.infer<typeof BoardRoute>

/** `orca front close`: a front by name or id, else the calling one; it closes after the answer. */
export const BoardCloseFront = lazyZodSchema(() =>
  z.object({
    front: OptionalString,
    force: z.boolean().optional(),
    caller: z
      .object({
        worktreeId: OptionalString,
        paneKey: OptionalString
      })
      .optional()
  })
)

/** `orca front child`: a child task of this front's task, in a front of its own. */
export const BoardOpenChildFront = lazyZodSchema(() =>
  z.object({
    title: OptionalString,
    preset: OptionalString,
    project: OptionalString,
    skill: OptionalString,
    brief: OptionalString,
    kind: OptionalString,
    agent: OptionalString,
    caller: z
      .object({
        worktreeId: OptionalString,
        paneKey: OptionalString
      })
      .optional()
  })
)

/** `orca front presets`: the saved child-front presets. */
export const BoardFrontPresets = lazyZodSchema(() => z.object({}))

/** `orca front mail-wake`: the Claude session in this pane wakes on its own mail, through its hook. */
export const BoardMailWake = lazyZodSchema(() =>
  z.object({
    paneKey: z.string().min(1),
    claudeSession: z.string().min(1)
  })
)

/** `orca automations watch-pr <Azure DevOps PR link>`: a one-shot wait for the calling pane. */
export const BoardWatchAdoPr = lazyZodSchema(() =>
  z.object({
    url: OptionalString,
    until: OptionalString,
    prompt: OptionalString,
    caller: z
      .object({
        worktreeId: OptionalString,
        paneKey: OptionalString
      })
      .optional()
  })
)
