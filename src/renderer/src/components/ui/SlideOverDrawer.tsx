import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useFocusTrap } from './motion'
import { usePresence } from './usePresence'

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
  const panelRef = useRef<HTMLElement>(null)
  const { mounted, visible } = usePresence(open, 210)

  useFocusTrap(panelRef, open)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('[data-library-overlay]') ||
        document.querySelector('[data-modal-overlay]') ||
        document.querySelector('[data-model-switcher]') ||
        document.querySelector('[data-overflow-menu]')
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

  if (!mounted) return null

  return createPortal(
    <div
      data-slideover-drawer
      className={`fixed inset-0 z-40 flex justify-end bg-black/22 dark:bg-black/48 backdrop-blur-[1.5px] transition-opacity duration-200 ease-out ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      onMouseDown={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <aside
        ref={panelRef}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          transition:
            'transform 230ms var(--ease-out-expo), opacity 180ms ease'
        }}
        className={`${widthClass} max-w-[92vw] h-full flex flex-col border-l border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#17181B] text-zinc-900 dark:text-zinc-100 shadow-[-12px_0_32px_rgba(0,0,0,0.06)] dark:shadow-[-12px_0_32px_rgba(0,0,0,0.4)] outline-none ${
          visible ? 'translate-x-0 opacity-100' : 'translate-x-7 opacity-0'
        }`}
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
              className="ae-press w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 selectable">{children}</div>

        {footer && (
          <div className="shrink-0 px-5 py-3 border-t border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/75 dark:bg-[#141518] flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </aside>
    </div>,
    document.body
  )
}
