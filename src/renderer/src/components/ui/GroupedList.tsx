import React, { useState } from 'react'
import { ChevronRight, ChevronsUpDown } from 'lucide-react'

export const INLINE_INPUT =
  'min-w-0 bg-transparent border-0 outline-none text-right text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 rounded-[6px] px-1.5 py-1 -mr-1.5 focus:bg-black/[0.04] dark:focus:bg-white/[0.06] focus:ring-2 focus:ring-[#225d4e]/25 dark:focus:ring-[#5cb89e]/30 transition-[background-color,box-shadow] duration-150'

export const INLINE_SELECT = `${INLINE_INPUT} appearance-none pr-5 cursor-default`

export const INLINE_DATE_INPUT = `${INLINE_INPUT} tabular-nums [color-scheme:light] dark:[color-scheme:dark]`

export const INLINE_NUMBER_CLEAN =
  '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none'

export const SelectChevron: React.FC<{
  className?: string
  children: React.ReactNode
}> = ({ className = '', children }) => (
  <span className={`relative inline-flex min-w-0 items-center justify-end ${className}`}>
    {children}
    <ChevronsUpDown
      aria-hidden="true"
      className="pointer-events-none absolute right-0.5 size-3 text-zinc-400 dark:text-zinc-500"
    />
  </span>
)

export interface GroupedSectionProps {
  caption?: React.ReactNode
  footnote?: React.ReactNode
  className?: string
  children: React.ReactNode
}

export const GroupedSection: React.FC<GroupedSectionProps> = ({
  caption,
  footnote,
  className = '',
  children
}) => (
  <section className={className}>
    {caption && (
      <div className="px-3.5 mb-1.5 text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
        {caption}
      </div>
    )}
    <div className="ae-well overflow-hidden">{children}</div>
    {footnote && (
      <p className="px-3.5 mt-1.5 text-[11.5px] leading-relaxed text-zinc-400 dark:text-zinc-500">
        {footnote}
      </p>
    )}
  </section>
)

export interface GroupedRowProps {
  label: React.ReactNode
  htmlFor?: string
  trailing?: React.ReactNode
  align?: 'center' | 'start'
  labelWidthClass?: string
  className?: string
  children: React.ReactNode
}

export const GroupedRow: React.FC<GroupedRowProps> = ({
  label,
  htmlFor,
  trailing,
  align = 'center',
  labelWidthClass = 'w-[84px]',
  className = '',
  children
}) => {
  const labelClass = `${labelWidthClass} shrink-0 text-[13px] text-zinc-600 dark:text-zinc-300 ${
    align === 'start' ? 'pt-1' : ''
  }`

  return (
    <div
      className={`ae-hairline-inset min-h-[40px] px-3.5 flex gap-3 ${
        align === 'start' ? 'items-start py-2' : 'items-center'
      } ${className}`}
    >
      {htmlFor ? (
        <label htmlFor={htmlFor} className={labelClass}>
          {label}
        </label>
      ) : (
        <div className={labelClass}>{label}</div>
      )}
      <div
        className={
          align === 'start'
            ? 'flex-1 min-w-0 flex flex-col gap-1.5 text-[13px]'
            : 'flex-1 min-w-0 flex items-center justify-end gap-1.5 text-[13px]'
        }
      >
        {children}
      </div>
      {trailing && <div className="shrink-0 flex items-center">{trailing}</div>}
    </div>
  )
}

export interface DisclosureProps {
  label: React.ReactNode
  hint?: React.ReactNode
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
  children: React.ReactNode
}

export const Disclosure: React.FC<DisclosureProps> = ({
  label,
  hint,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  className = '',
  children
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const isControlled = controlledOpen !== undefined
  const isOpen = isControlled ? controlledOpen : internalOpen

  const toggle = (): void => {
    const next = !isOpen
    if (!isControlled) setInternalOpen(next)
    onOpenChange?.(next)
  }

  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={toggle}
        className="h-8 -ml-1 px-1 rounded-md inline-flex items-center gap-1.5 text-[13px] text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors outline-none"
      >
        <ChevronRight
          aria-hidden="true"
          style={{ transitionTimingFunction: 'var(--ease-move)' }}
          className={`w-3 h-3 shrink-0 text-zinc-400 dark:text-zinc-500 transition-transform duration-200 ${
            isOpen ? 'rotate-90' : 'rotate-0'
          }`}
        />
        <span>{label}</span>
        {hint && (
          <span className="text-[12px] font-normal text-zinc-400 dark:text-zinc-500">{hint}</span>
        )}
      </button>
      <div className="ae-collapse" data-open={isOpen ? 'true' : 'false'}>
        <div aria-hidden={!isOpen} inert={!isOpen || undefined}>
          <div className="pt-2">{children}</div>
        </div>
      </div>
    </div>
  )
}
