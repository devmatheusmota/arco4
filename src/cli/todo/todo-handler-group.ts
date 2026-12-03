import type { HandlerGroup } from '../dispatch/handler-group-manifest'

export const TODO_HANDLER_GROUP: HandlerGroup = {
  name: 'todo',
  keys: ['todo'],
  load: async () => (await import('./todo-command.js')).TODO_HANDLERS
}

export const FRONT_HANDLER_GROUP: HandlerGroup = {
  name: 'front',
  keys: ['front close'],
  load: async () => (await import('./front-close-command.js')).FRONT_HANDLERS
}
