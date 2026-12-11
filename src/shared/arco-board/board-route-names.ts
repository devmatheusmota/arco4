// The board's routes, the Arco 3 `/cli/<route>` names `orca todo` and the board page call.
export const BOARD_ROUTE_NAMES = [
  'todo',
  'todo/list',
  'todo/show',
  'todo/edit',
  'todo/delete',
  'todo/current',
  'todo/link',
  'todo/plan',
  'project/list',
  'project/add',
  'project/edit',
  'approval/ask',
  'approval/list',
  'approval/withdraw',
  'notify'
] as const

export type BoardRouteName = (typeof BOARD_ROUTE_NAMES)[number]
