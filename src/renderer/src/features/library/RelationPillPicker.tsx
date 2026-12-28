import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Check, Plus, X } from 'lucide-react'
import { CHIP_ACTIVE, CHIP_BASE, ICON_BUTTON_BASE, ICON_BUTTON_IDLE, INPUT } from './constants'

interface Option {
  id: string
  name: string
}

interface Props {
  label: string
  options: Option[]
  value: string[]
  onChange?: (value: string[]) => void
  onNavigate?: (id: string) => void
}

export function AnchoredPopover({ trigger, width, className, busy = false, onClose, children }: {
  trigger: RefObject<HTMLButtonElement | null>
  width: number
  className: string
  busy?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const anchor = trigger.current
    const element = panel.current
    if (!anchor || !element) return
    const position = () => {
      const rect = anchor.getBoundingClientRect()
      const margin = 8
      const gap = 6
      const viewportWidth = document.documentElement.clientWidth
      const viewportHeight = document.documentElement.clientHeight
      const panelWidth = Math.max(0, Math.min(width, viewportWidth - 2 * margin))
      const above = Math.max(0, rect.top - gap - margin)
      const below = Math.max(0, viewportHeight - rect.bottom - gap - margin)
      element.style.width = `${panelWidth}px`
      const contentHeight = element.scrollHeight + element.offsetHeight - element.clientHeight
      const placeAbove = below < contentHeight && above > below
      const height = Math.min(contentHeight, placeAbove ? above : below)
      const top = placeAbove ? rect.top - gap - height : rect.bottom + gap
      element.style.maxHeight = `${height}px`
      element.style.top = `${Math.max(margin, Math.min(top, viewportHeight - margin - height))}px`
      element.style.left = `${Math.max(margin, Math.min(rect.left, viewportWidth - margin - panelWidth))}px`
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(anchor)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    const focus = element.querySelector<HTMLElement>('[data-autofocus], button:not(:disabled)') ?? element
    focus.focus({ preventScroll: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [trigger, width])

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (busy || !(event.target instanceof Node)) return
      if (!panel.current?.contains(event.target) && !trigger.current?.contains(event.target)) onClose()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      event.preventDefault()
      if (!busy) {
        onClose()
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [trigger, busy, onClose])

  return createPortal(
    <div
      ref={panel} data-library-popover tabIndex={-1}
      style={{ animationDuration: '160ms', animationTimingFunction: 'var(--ease-sheet)' }}
      className="ae-popover ae-popover-in fixed z-[55] overflow-y-auto outline-none"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (!busy) {
            onClose()
            trigger.current?.focus()
          }
        } else if (event.key === 'Tab') {
          const controls = event.currentTarget.querySelectorAll('input:not(:disabled), select:not(:disabled), button:not(:disabled)')
          if (!controls.length || event.target === controls[event.shiftKey ? 0 : controls.length - 1]) {
            event.preventDefault()
            event.stopPropagation()
            if (!busy) onClose()
            trigger.current?.focus()
          }
        }
      }}
    >
      <div className={className}>{children}</div>
    </div>,
    document.body
  )
}

export function RelationPillPicker({ label, options, value, onChange, onNavigate }: Props) {
  const toggle = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const matching = options.filter(({ name }) => name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const select = (id: string) => onChange?.(value.includes(id) ? value.filter((entry) => entry !== id) : [...value, id])

  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">{label}</div>
      <div className="flex flex-wrap items-center gap-1.5">
        {value.map((id) => {
          const option = options.find((entry) => entry.id === id)
          if (!option) return null
          return (
            <span key={id} className={`${CHIP_BASE} ${CHIP_ACTIVE} py-0.5`}>
              {onNavigate ? (
                <button type="button" className="max-w-44 truncate hover:underline" onClick={() => onNavigate(id)}>{option.name}</button>
              ) : <span className="max-w-44 truncate">{option.name}</span>}
              {onChange && (
                <button type="button" aria-label={`移除${option.name}`} onClick={() => select(id)}>
                  <X className="size-3" />
                </button>
              )}
            </span>
          )
        })}
        {onChange && (
          <div>
            <button
              ref={toggle}
              type="button"
              className={`${ICON_BUTTON_BASE} ${ICON_BUTTON_IDLE} px-2 py-1.5 text-[11px]`}
              aria-label={`选择${label}`}
              aria-expanded={open}
              onClick={() => { setQuery(''); setOpen(!open) }}
            >
              <Plus className="size-3" /> 添加
            </button>
            {open && (
              <AnchoredPopover trigger={toggle} width={224} className="p-2" onClose={() => setOpen(false)}>
                <input data-autofocus className={`${INPUT} w-full`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`搜索${label}`} aria-label={`搜索${label}`} />
                <div className="mt-1 max-h-44 overflow-y-auto">
                  {matching.map(({ id, name }) => (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={value.includes(id)}
                      onClick={() => select(id)}
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
                    >
                      <span className="truncate">{name}</span>
                      {value.includes(id) && <Check className="size-3.5 shrink-0 text-[#225d4e] dark:text-emerald-300" />}
                    </button>
                  ))}
                  {!matching.length && <p className="p-2 text-xs text-zinc-500 dark:text-zinc-400">没有匹配项</p>}
                </div>
              </AnchoredPopover>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
