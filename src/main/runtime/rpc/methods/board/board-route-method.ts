import { BoardCloseFront, BoardRoute } from '../../../../../shared/rpc-contract/board-route-params'
import { defineMethod } from '../../core'

/** The Arco task board behind `orca todo`; answers `{ ok, message?, data? }` as the routes do. */
export const BOARD_METHODS = [
  defineMethod({
    name: 'board.route',
    permission: 'workspace',
    share: 'not-shared',
    params: BoardRoute,
    handler: async ({ route, params, caller }) => {
      const { runBoardRoute } = await import('../../../../arco-board/board-route-runner')
      return runBoardRoute(route, params ?? {}, caller ?? {})
    }
  }),
  defineMethod({
    // `orca front close`: answers first, then main stops the front, the caller's terminal included.
    name: 'board.closeFront',
    permission: 'workspace',
    share: 'not-shared',
    params: BoardCloseFront,
    handler: async ({ front, force, caller }) => {
      const { closeFront } = await import('../../../../arco-board/front-close')
      return closeFront({ front, force }, caller ?? {})
    }
  })
]
