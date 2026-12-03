import React from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { cn } from '@/lib/class-names'

export type ArcoBoardChoiceOption<T extends string> = {
  value: T
  label: string
  leading?: React.ReactNode
}

/** A compact Select for one field of a task. */
export function ArcoBoardChoice<T extends string>({
  value,
  label,
  options,
  onChange,
  className
}: {
  value: T
  label: string
  options: readonly ArcoBoardChoiceOption<T>[]
  onChange: (value: T) => void
  className?: string
}): React.JSX.Element {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        const picked = options.find((option) => option.value === next)
        if (picked && picked.value !== value) {
          onChange(picked.value)
        }
      }}
    >
      <SelectTrigger size="xs" aria-label={label} className={cn('max-w-full min-w-0', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            <span className="flex items-center gap-1.5">
              {option.leading}
              {option.label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
