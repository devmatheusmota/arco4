// What a row's button does: start or resume (open a front, or ask how), go to the front, chase.
import React from 'react'
import { toast } from 'sonner'
import type { useTranslate } from '@/i18n/use-translate'
import { revealTerminalPane } from '@/lib/workspace/activation/reveal-terminal-pane'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { useAppStore } from '@/store/index'
import type {
  ArcoBoardOpenFrontRequest,
  ArcoBoardSnapshot
} from '../../../../shared/arco-board/arco-board-ipc-types'
import {
  addBusinessDays,
  FOLLOW_UP_BUSINESS_DAYS,
  type DateKey
} from '../../../../shared/arco-board/business-days'
import type { FrontTie } from '../../../../shared/arco-board/front-identity'
import { todoStatusOf } from '../../../../shared/arco-board/task-kinds'
import { getRepoIdFromWorktreeId } from '../../../../shared/worktree/id'
import type { TodoItem } from '../../../../shared/arco-board/task-types'
import { arcoChasePrompt } from './arco-board-chase-prompt'
import { arcoContestPrompt } from './arco-board-contest-prompt'
import { arcoFrontPrompt } from './arco-board-front-prompt'
import { arcoStageLabel } from './arco-board-labels'
import { frontPaneTarget } from './arco-board-session-target'
import type { ArcoBoardTaskRow } from './arco-board-list-model'
import { dayOf } from './arco-board-today'
import { dayMonth } from './arco-board-today-labels'
import type { ArcoChaseMode } from './ArcoBoardChaseDialog'
import type { ArcoBoardRowActions } from './ArcoBoardTaskRowParts'
import type { ArcoBoardSnapshotState } from './use-arco-board-snapshot'
import { showWorktreeRefusalToast } from '../sidebar/workspace-actions/deletion/failed-cleanup-refusal-toast'

/** A task's front, and the pane on it the task was last worked from when that tab is still open. */
export function goToFront(front: FrontTie, links: TodoItem['sessions']): void {
  const pane = frontPaneTarget(useAppStore.getState().tabsByWorktree, front, links)
  if (pane) {
    revealTerminalPane(pane)
  } else {
    activateAndRevealWorktree(front.id)
  }
}

type Deps = {
  t: ReturnType<typeof useTranslate>
  snapshot: ArcoBoardSnapshot | null
  reload: () => Promise<void>
  runRoute: ArcoBoardSnapshotState['runRoute']
  today: DateKey
}

export function useArcoBoardTodayActions({ t, snapshot, reload, runRoute, today }: Deps) {
  // The task the front dialog is for; `start` offers "only mark as working" too.
  const [frontFor, setFrontFor] = React.useState<{ todoId: string; start: boolean } | null>(null)
  const [frontRound, setFrontRound] = React.useState(0)
  const [chaseFor, setChaseFor] = React.useState<string | null>(null)
  const [contestFor, setContestFor] = React.useState<string | null>(null)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const nextChase = addBusinessDays(today, FOLLOW_UP_BUSINESS_DAYS)
  const openFront = async (request: ArcoBoardOpenFrontRequest): Promise<string | null> => {
    const api = window.api.arcoBoard
    if (!api) {
      return t('arcoBoard.unavailable', 'The task board is only available in the desktop app.')
    }
    const result = await api.openFront(request)
    if (!result.ok) {
      return result.message
    }
    // The row reads the front from this window's worktrees: until it lists the new one, the button
    // would offer Start again.
    await Promise.all([
      reload(),
      useAppStore
        .getState()
        .fetchWorktrees(getRepoIdFromWorktreeId(result.worktreeId))
        .catch(() => false)
    ])
    toast.success(t('arcoBoard.frontOpened', 'Front open'), {
      id: `front:${request.todoId}`,
      description: result.todo?.title,
      action: {
        label: t('arcoBoard.focusSession', 'Go to session'),
        onClick: () =>
          goToFront({ id: result.worktreeId }, [
            { projectId: '', terminalId: result.paneKey, agent: '', startedAt: Date.now() }
          ])
      }
    })
    return null
  }

  const openFrontDialog = (todoId: string, start: boolean): void => {
    setFrontRound((round) => round + 1)
    setFrontFor({ todoId, start })
  }
  const startTask = async ({ todo, button }: ArcoBoardTaskRow): Promise<void> => {
    if (!todo.projectId) {
      openFrontDialog(todo.id, button === 'start')
      return
    }
    setBusyId(todo.id)
    const refusal = await openFront({
      todoId: todo.id,
      agent: 'claude',
      worktree: 'new',
      prompt: arcoFrontPrompt(todo)
    })
    setBusyId(null)
    if (refusal) {
      showWorktreeRefusalToast(refusal)
    }
  }
  const markWorking = async (todoId: string): Promise<string | null> => {
    const result = await runRoute('todo/edit', { ref: todoId, status: 'in_progress' })
    return result.ok ? null : result.message
  }
  const chaseTask = async (todo: TodoItem, mode: ArcoChaseMode): Promise<string | null> => {
    if (mode === 'write') {
      const since = snapshot?.stageSince?.[todo.id] ?? todo.createdAt
      const refusal = await openFront({
        todoId: todo.id,
        agent: 'claude',
        worktree: 'none',
        purpose: 'chase',
        prompt: arcoChasePrompt(todo, arcoStageLabel(todoStatusOf(todo)), dayMonth(dayOf(since)))
      })
      if (refusal) {
        return refusal
      }
    }
    const result = await runRoute('todo/edit', {
      ref: todo.id,
      followUpAt: nextChase,
      ...(mode === 'recorded'
        ? {
            appendNotes: t('arcoBoard.chasedNote', 'Chased {{person}} on {{date}}.', {
              person: todo.person ?? t('arcoBoard.chasePersonless', 'the person'),
              date: dayMonth(today)
            })
          }
        : {})
    })
    return result.ok ? null : result.message
  }
  const contestTask = (
    todo: TodoItem,
    reason: string,
    prints: readonly string[]
  ): Promise<string | null> => {
    const since = snapshot?.stageSince?.[todo.id] ?? todo.completedAt ?? todo.createdAt
    return openFront({
      todoId: todo.id,
      agent: 'claude',
      worktree: 'none',
      purpose: 'contest',
      prompt: arcoContestPrompt(
        todo,
        reason,
        arcoStageLabel(todoStatusOf(todo)),
        dayMonth(dayOf(since)),
        prints
      )
    })
  }
  const rowActions: ArcoBoardRowActions = {
    busyId,
    onStart: (row: ArcoBoardTaskRow) => void startTask(row),
    onGo: ({ todo }: ArcoBoardTaskRow) => {
      if (todo.session) {
        goToFront(todo.session, todo.sessions)
      }
    },
    onChase: ({ todo }: ArcoBoardTaskRow) => setChaseFor(todo.id)
  }
  return {
    frontFor,
    frontRound,
    closeFrontDialog: () => setFrontFor(null),
    chaseFor,
    closeChaseDialog: () => setChaseFor(null),
    contestFor,
    openContestDialog: (todoId: string) => setContestFor(todoId),
    closeContestDialog: () => setContestFor(null),
    nextChase,
    openFront,
    openFrontDialog,
    markWorking,
    chaseTask,
    contestTask,
    rowActions
  }
}
