import {
  BoardCloseFront,
  BoardFrontPresets,
  BoardMailWake,
  BoardOpenChildFront,
  BoardRoute,
  BoardWatchAdoPr
} from '../../../../../shared/rpc-contract/board-route-params'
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
  }),
  defineMethod({
    // `orca front child`: answers once the child front has opened.
    name: 'board.openChildFront',
    permission: 'workspace',
    share: 'not-shared',
    params: BoardOpenChildFront,
    handler: async ({ caller, ...params }) => {
      const { openChildFront } = await import('../../../../arco-board/child-front-open')
      return openChildFront(params, caller ?? {})
    }
  }),
  defineMethod({
    name: 'board.frontPresets',
    permission: 'workspace',
    share: 'not-shared',
    params: BoardFrontPresets,
    handler: async () => {
      const [{ readyArcoBoard }, { readFrontPresets, FRONT_PRESETS_FILE }] = await Promise.all([
        import('../../../../arco-board/board-route-runner'),
        import('../../../../arco-board/child-front-open')
      ])
      const board = await readyArcoBoard()
      return {
        presets: await readFrontPresets(board.dir),
        file: `${board.dir}/${FRONT_PRESETS_FILE}`
      }
    }
  }),
  defineMethod({
    // `orca front mail-wake`: from then on this pane's Claude session learns of mail through its hook.
    name: 'board.mailWake',
    permission: 'workspace',
    share: 'not-shared',
    params: BoardMailWake,
    handler: async ({ paneKey, claudeSession }, { runtime }) => {
      const { noteClaudeMailWake } = await import('../../../../arco-board/claude-mail-wake')
      return noteClaudeMailWake(
        paneKey,
        claudeSession,
        () => runtime.getAgentStatusSnapshotFn?.() ?? []
      )
    }
  }),
  defineMethod({
    name: 'board.watchAdoPr',
    permission: 'workspace',
    share: 'not-shared',
    params: BoardWatchAdoPr,
    handler: async ({ caller, ...params }) => {
      const { openAdoPrPaneWatch } = await import('../../../../arco-board/ado-pr-pane-watch-open')
      return openAdoPrPaneWatch(params, caller ?? {})
    }
  })
]
