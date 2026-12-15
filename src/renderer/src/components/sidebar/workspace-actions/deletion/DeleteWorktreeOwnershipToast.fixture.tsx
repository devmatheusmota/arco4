import { useEffect } from 'react'
import { toast } from 'sonner'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { Toaster } from '../../../ui/sonner'
import { showDeleteWorktreeFailureToast } from './delete-worktree-failure-toast'

const PATH = '/home/fixture/orca/workspaces/api/MEU-PR-12696-media-geral'
const TRASH = '/home/fixture/orca/workspaces/api/.orca-trash-ac46853c-ad89-492b-a703-21089e4a0e53'

function OwnershipFailureToast(): React.JSX.Element {
  useEffect(() => {
    showDeleteWorktreeFailureToast({
      error: `Failed to delete worktree at ${PATH}. ${TRASH}/features/medtrack/dist/app.module.js could not be deleted: you do not have permission to change ${TRASH}/features/medtrack/dist (it may be owned by another user). Change its owner or permissions, then retry deletion. If you removed the folder at ${PATH} yourself, retry deletion to finish cleanup.`,
      canForceDelete: false,
      forceDeleteReason: null,
      onViewChanges: () => {},
      onForceDelete: () => {},
      onDeleteAnyway: () => {},
      onDeleteAsAdmin: () => {},
      worktreeId: `api::${PATH}`,
      executionHostId: null,
      worktreeName: 'MEU-PR-12696-media-geral'
    })
    return () => {
      toast.dismiss()
    }
  }, [])
  return (
    <>
      <div className="h-[900px]" />
      <Toaster toastOptions={{ className: 'font-sans text-sm' }} />
    </>
  )
}

/** A build folder owned by root blocked the delete; the toast offers to finish it as administrator. */
export const ownedByAnotherUser = defineFixture({
  width: 1280,
  render: () => <OwnershipFailureToast />,
  interact: async () => {
    const deadline = performance.now() + 3000
    while (!document.querySelector('[data-sonner-toast][data-mounted="true"]')) {
      if (performance.now() > deadline) {
        throw new Error('Timed out waiting for the toast')
      }
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
})
