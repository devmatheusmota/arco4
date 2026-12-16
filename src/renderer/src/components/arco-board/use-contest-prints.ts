import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { useMountedRef } from '@/hooks/useMountedRef'
import { formatClipboardImagePasteError } from '@/components/terminal-pane/input/paste/terminal-pane-paste-execution'
import { useNativeChatComposerAttachmentPreviews } from '@/components/native-chat/attachments/chips/use-native-chat-composer-attachment-previews'
import type { NativeChatComposerImageAttachment } from '@/components/native-chat/attachments/chips/native-chat-image-attachment'
import { clipboardEventImageFile } from '../../../../shared/native-chat/input/composer/native-chat-clipboard-event'
import { assertClipboardImageByteLengthWithinLimit } from '../../../../shared/clipboard/clipboard-image'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'

const NO_PENDING: readonly NativeChatComposerImageAttachment[] = []

// The contest session runs on this machine, so a local temp file is a path it can read.
async function savePrint(file: File): Promise<string | null> {
  assertClipboardImageByteLengthWithinLimit(file.size)
  return window.api.ui.saveClipboardImageAsTempFile({
    eventImageBytes: new Uint8Array(await file.arrayBuffer())
  })
}

/** Screenshots pasted or dropped on the contest dialog, saved as files the session opens. */
export function useContestPrints(): {
  prints: NativeChatComposerImageAttachment[]
  printPaths: string[]
  saving: boolean
  addPrints: (files: readonly File[]) => void
  handlePaste: (event: React.ClipboardEvent) => void
  removePrint: (id: string) => void
} {
  const mountedRef = useMountedRef()
  const [prints, setPrints] = useState<NativeChatComposerImageAttachment[]>([])
  const { previews, setPreview } = useNativeChatComposerAttachmentPreviews(prints, NO_PENDING)

  const removePrint = useCallback((id: string): void => {
    setPrints((current) => current.filter((print) => print.id !== id))
  }, [])

  const addPrints = useCallback(
    (files: readonly File[]): void => {
      for (const file of files) {
        const id = createNonSecureContextUuid()
        setPrints((current) => [...current, { id, path: '', pending: true }])
        setPreview(id, URL.createObjectURL(file))
        const settle = (path: string | null): void => {
          if (!mountedRef.current) {
            return
          }
          if (!path) {
            removePrint(id)
            return
          }
          setPrints((current) =>
            current.map((print) => (print.id === id ? { ...print, path, pending: false } : print))
          )
        }
        savePrint(file).then(settle, (error: unknown) => {
          settle(null)
          toast.error(formatClipboardImagePasteError(error))
        })
      }
    },
    [mountedRef, removePrint, setPreview]
  )

  const handlePaste = useCallback(
    (event: React.ClipboardEvent): void => {
      // Text wins: rich copies often carry an image rendition of their text.
      const file = event.clipboardData.getData('text/plain') ? null : clipboardEventImageFile(event)
      if (!file) {
        return
      }
      event.preventDefault()
      addPrints([file])
    },
    [addPrints]
  )

  return {
    prints: prints.map((print) =>
      previews.has(print.id) ? { ...print, previewUrl: previews.get(print.id) } : print
    ),
    printPaths: prints.flatMap((print) => (print.pending ? [] : [print.path])),
    saving: prints.some((print) => print.pending),
    addPrints,
    handlePaste,
    removePrint
  }
}
