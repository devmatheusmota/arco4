// Shape of a board task as the Arco 3 projects.json stores it; skills read these fields raw.

export type TodoKind =
  | 'review'
  | 'pr'
  | 'task'
  | 'refinement'
  | 'release'
  | 'investigation'
  | 'general'

/** Stored spelling (underscores); the tools and the command line print hyphens. */
export type TodoStatus =
  | 'todo'
  | 'in_progress'
  | 'review'
  | 'paused'
  | 'done'
  | 'review_pending'
  | 'review_waiting_author'
  | 'review_rereview'
  | 'pr_draft'
  | 'pr_waiting_review'
  | 'pr_changes_requested'
  | 'pr_waiting_revote'
  | 'pr_approved'
  | 'pr_waiting_hml'
  | 'task_todo'
  | 'task_blocked'
  | 'task_in_progress'
  | 'task_validating'
  | 'refinement_waiting_pm'
  | 'refinement_ready'
  | 'refinement_in_progress'
  | 'refinement_waiting_decision'
  | 'release_scope_open'
  | 'release_assembling'
  | 'release_waiting_devops'
  | 'release_pipeline'
  | 'release_testing'
  | 'release_followup'
  | 'investigation_open'
  | 'investigation_reply'
  | 'investigation_waiting_requester'
  | 'investigation_escalated'

export type TodoPriority = 'low' | 'normal' | 'high'

/** The front that claimed a task; outlives it so the task stays traceable. */
export type TodoSessionOwner = {
  /** The Orca worktree. */
  id: string
  /** On a project's own folder the front is a terminal tab, not the folder. */
  tabId?: string
  projectId?: string
  agent?: string
  name?: string
  cwd?: string
  linkedAt: number
}

/** Jump-back link to a pane started from the task; dropped when the pane closes. */
export type TodoSessionLink = {
  projectId: string
  terminalId: string
  agent: string
  startedAt: number
}

export type AdoPullRequest = {
  id: number
  repository?: string
  project?: string
}

export type TodoAdoRef = {
  org: string
  project: string
  workItemId: number
  prs?: AdoPullRequest[]
}

export type TodoItem = {
  id: string
  title: string
  completed: boolean
  tags: string[]
  priority: TodoPriority
  kind?: TodoKind
  status: TodoStatus
  createdAt: number
  completedAt?: number
  projectId?: string
  notes?: string
  session?: TodoSessionOwner
  sessions?: TodoSessionLink[]
  adoRef?: TodoAdoRef
  /** Arco 4: the task a child front was opened from (`orca front child`). */
  parentId?: string
  /** Who the task waits on, or who he owes it to when the move is his (`--person`). */
  person?: string
  /** Local date (`YYYY-MM-DD`) to chase the person; replaces the three-business-day rule. */
  followUpAt?: string
  /** His next move, written as a verb ("rodar /research 24522"); the Today row leads with it. */
  step?: string
  /** What has to happen before he can move; absent, the move is his. */
  wait?: TodoWait
  /** Local date the task is due: due today or overdue, it heads the day under Now. */
  dueAt?: string
  /** Local date the morning put the task in the day; on that date it is one of his steps. */
  plannedFor?: string
}

/**
 * What unblocks a task he cannot move: an answer someone owes him (the person is `person`, the
 * chase date `followUpAt`), another item (a board task id, or `#123` / `!45` in Azure DevOps), or
 * an outside event (a tag that has to leave a card). Only an owed answer is ever chased.
 */
export type TodoWait =
  | { on: 'answer'; since: number }
  | { on: 'item'; ref: string; since: number }
  | { on: 'event'; what: string; since: number }

/** Which side of his day a project belongs to; the board's switch shows one side at a time. */
export type BoardArea = 'work' | 'personal'

/** A board project: the Arco 3 id, name and directory, plus the Orca repo it maps to once ensured. */
export type BoardProject = {
  id: string
  name: string
  defaultCwd: string | null
  createdAt: number
  archived?: boolean
  color?: string
  orcaRepoId?: string
  /** Unset reads as personal: a project is work only when marked so. */
  area?: BoardArea
}

export type TodoEventSource = 'ui' | 'cli'

/** One status transition, one line of todo-events.jsonl (Arco 3 format). */
export type TodoEvent = {
  id: string
  from: TodoStatus | null
  to: TodoStatus
  kind: TodoKind
  at: number
  source: TodoEventSource
}
