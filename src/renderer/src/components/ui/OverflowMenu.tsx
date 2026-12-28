import React, { useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

export interface OverflowMenuItem {
  id: string
  label: string
  icon?: React.ReactNode
  disabled?: boolean
  danger?: boolean
  dividerBefore?: boolean
  onSelect: () => void
}

interface OverflowMenuProps {
  items: OverflowMenuItem[]
  align?: 'left' | 'right'
  label?: string
  triggerClassName?: string
  triggerIcon?: React.ReactNode
}

export const OverflowMenu: React.FC<OverflowMenuProps> = ({
  items,
  align = 'right',
  label = '更多操作',
  triggerClassName,
  triggerIcon
}) => {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent): void => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (items.length === 0) return null

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        title={label}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        className={
          triggerClassName ||
          'w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors'
        }
      >
        {triggerIcon || <MoreHorizontal className="w-4 h-4" />}
      </button>

      {open && (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full mt-1 z-50 min-w-[176px] py-1 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#1E2025] shadow-sm ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {items.map((item) => (
            <React.Fragment key={item.id}>
              {item.dividerBefore && (
                <div className="my-1 border-t border-black/[0.06] dark:border-white/[0.07]" />
              )}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
                className={`w-full px-3 py-1.5 text-left text-[12.5px] flex items-center gap-2 transition-colors disabled:opacity-40 ${
                  item.danger
                    ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/[0.08]'
                    : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.07]'
                }`}
              >
                {item.icon && <span className="shrink-0 opacity-75">{item.icon}</span>}
                <span className="truncate">{item.label}</span>
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  )
}
