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
