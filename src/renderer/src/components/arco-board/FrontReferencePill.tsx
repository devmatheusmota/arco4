import React from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

const COPIED_MS = 1500

/**
 * The front's reference, always in view beside its tabs. A click copies it, to name this front in
 * another one ("look at front <ref>"); the check stands in for a moment as the confirmation.
 */
export function FrontReferencePill({ reference }: { reference: string }): React.JSX.Element {
  const t = useTranslate()
  const [copied, setCopied] = React.useState(false)
  React.useEffect(() => {
    if (!copied) {
      return
    }
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS)
    return () => window.clearTimeout(timer)
  }, [copied])
  const label = t('arcoBoard.frontReferenceCopy', 'Copy the front reference ({{ref}})', {
    ref: reference
  })
  const copy = async (): Promise<void> => {
    try {
      await window.api.ui.writeClipboardText(reference)
      setCopied(true)
    } catch {
      toast.error(t('arcoBoard.frontReferenceCopyFailed', 'Could not copy the front reference'))
    }
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge asChild variant="frontReference">
          <button
            type="button"
            data-front-reference={reference}
            data-copied={copied}
            aria-label={label}
            onClick={() => void copy()}
          >
            {copied ? <Check aria-hidden /> : null}
            <span className="truncate">{reference}</span>
          </button>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {copied ? t('arcoBoard.frontReferenceCopied', 'Reference copied') : label}
      </TooltipContent>
    </Tooltip>
  )
}
