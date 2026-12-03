import React from 'react'
import { Pencil } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/class-names'

/** Text that turns into a field on click; Enter or blur saves, Esc backs out. */
export function ArcoBoardEditableText({
  value,
  label,
  placeholder,
  maxLength,
  onSave,
  className
}: {
  value: string
  label: string
  placeholder?: string
  maxLength: number
  /** Absent: plain text. Resolves false to stay in the field after a refusal. */
  onSave?: (value: string) => Promise<boolean>
  className?: string
}): React.JSX.Element {
  const [draft, setDraft] = React.useState<string | null>(null)
  const saving = React.useRef(false)
  if (!onSave) {
    return (
      <span className={cn('break-words', !value && 'text-muted-foreground', className)}>
        {value || placeholder}
      </span>
    )
  }
  if (draft === null) {
    return (
      <button
        type="button"
        onClick={() => setDraft(value)}
        aria-label={label}
        className={cn(
          'group/edit -mx-1 flex max-w-full items-start gap-1.5 rounded-sm px-1 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className
        )}
      >
        <span className={cn('min-w-0 break-words', !value && 'text-muted-foreground')}>
          {value || placeholder}
        </span>
        <Pencil className="mt-1 size-3 shrink-0 text-muted-foreground opacity-0 group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100" />
      </button>
    )
  }
  const commit = async (): Promise<void> => {
    if (saving.current) {
      return
    }
    if (draft.trim() === value.trim()) {
      setDraft(null)
      return
    }
    saving.current = true
    const saved = await onSave(draft)
    saving.current = false
    if (saved) {
      setDraft(null)
    }
  }
  return (
    <Input
      autoFocus
      value={draft}
      maxLength={maxLength}
      aria-label={label}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          void commit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          setDraft(null)
        }
      }}
      className="h-7 text-[13px]"
    />
  )
}
