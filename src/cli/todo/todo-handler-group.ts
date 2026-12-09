import type { HandlerGroup } from '../dispatch/handler-group-manifest'

export const TODO_HANDLER_GROUP: HandlerGroup = {
  name: 'todo',
  keys: ['todo'],
  load: async () => (await import('./todo-command.js')).TODO_HANDLERS
}

export const FRONT_HANDLER_GROUP: HandlerGroup = {
  name: 'front',
  keys: ['front close', 'front child', 'front presets', 'front mail-wake'],
  load: async () => ({
    ...(await import('./front-close-command.js')).FRONT_HANDLERS,
    ...(await import('./front-child-command.js')).FRONT_CHILD_HANDLERS,
    ...(await import('./front-mail-wake-command.js')).FRONT_MAIL_WAKE_HANDLERS
  })
}
