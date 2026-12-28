import React, { useEffect } from 'react'
import { X } from 'lucide-react'

interface SlideOverDrawerProps {
  open: boolean
  title: string
  subtitle?: string
  widthClass?: string
  headerActions?: React.ReactNode
  footer?: React.ReactNode
  onClose: () => void
  children: React.ReactNode
}

export const SlideOverDrawer: React.FC<SlideOverDrawerProps> = ({
  open,
  title,
  subtitle,
  widthClass = 'w-[480px]',
  headerActions,
  footer,
  onClose,
  children
}) => {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('[data-library-overlay]') ||
        document.querySelector('[data-modal-overlay]')
      ) {
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/20 dark:bg-black/45"
      onMouseDown={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <aside
        onMouseDown={(e) => e.stopPropagation()}
        style={{ animation: 'ae-drawer-in 150ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        className={`${widthClass} max-w-[92vw] h-full flex flex-col border-l border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#17181B] text-zinc-900 dark:text-zinc-100`}
      >
        <div className="h-12 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold tracking-tight truncate">{title}</h2>
            {subtitle && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭抽屉"
              className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 selectable">{children}</div>

        {footer && (
          <div className="shrink-0 px-5 py-3 border-t border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#141518] flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </aside>
    </div>
  )
}
