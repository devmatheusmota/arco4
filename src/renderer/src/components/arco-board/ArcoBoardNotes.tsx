import React from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { CommentMarkdownAsync } from '@/components/comment-markdown/comment-markdown-lazy'
import { TODO_NOTES_MAX_LENGTH } from '../../../../shared/arco-board/task-normalization'
import { confirmOnEnter } from './textarea-enter-confirm'

/** Notes rendered as markdown, with an edit mode that saves the whole text at once. */
export function ArcoBoardNotes({
  notes,
  onSave
}: {
  notes: string
  onSave?: (notes: string) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  // Mounted per task (the detail is keyed by it), so a draft never moves to another task.
  const [draft, setDraft] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)
  const save = async (): Promise<void> => {
    if (draft === null || !onSave || saving) {
      return
    }
    setSaving(true)
    const saved = await onSave(draft)
    setSaving(false)
    if (saved) {
      setDraft(null)
    }
  }
  return (
    <section
      className="border-t border-border py-2"
      aria-label={t('arcoBoard.field.notes', 'Notes')}
    >
      <div className="flex h-7 items-center justify-between">
        <span className="text-xs text-muted-foreground">{t('arcoBoard.field.notes', 'Notes')}</span>
        {onSave && draft === null ? (
          <Button variant="ghost" size="xs" onClick={() => setDraft(notes)}>
            {t('arcoBoard.editNotes', 'Edit')}
          </Button>
        ) : null}
      </div>
      {draft !== null ? (
        <div className="flex flex-col gap-2">
          <Textarea
            autoFocus
            value={draft}
            maxLength={TODO_NOTES_MAX_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                setDraft(null)
                return
              }
              confirmOnEnter(event, () => void save())
            }}
            placeholder={t(
              'arcoBoard.notesPlaceholder',
              'Context, acceptance criteria, links. The agent reads this too.'
            )}
            variant="code"
            className="min-h-48"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="xs" onClick={() => setDraft(null)} disabled={saving}>
              {t('arcoBoard.cancel', 'Cancel')}
            </Button>
            <Button size="xs" onClick={() => void save()} disabled={saving}>
              {t('arcoBoard.saveNotes', 'Save notes')}
            </Button>
          </div>
        </div>
      ) : notes ? (
        <CommentMarkdownAsync content={notes} variant="document" className="text-[13px]" />
      ) : (
        <p className="text-[13px] text-muted-foreground">{t('arcoBoard.noNotes', 'No notes')}</p>
      )}
    </section>
  )
}
