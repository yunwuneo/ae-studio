import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useFocusTrap } from './motion'
import { usePresence } from './usePresence'

export type ModalSize = 'alert' | 'sm' | 'md' | 'lg'

export interface ModalShellProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  widthClass?: string
  size?: ModalSize
  hideTitle?: boolean
  busy?: boolean
  footer?: React.ReactNode
  footerHint?: React.ReactNode
  onSubmitShortcut?: () => void
  variant?: 'sheet' | 'alert'
  children: React.ReactNode
}

const SIZE_WIDTH_CLASS: Record<ModalSize, string> = {
  alert: 'w-[300px]',
  sm: 'w-[440px]',
  md: 'w-[560px]',
  lg: 'w-[720px]'
}

function isTopMostModal(overlayEl: HTMLElement | null): boolean {
  if (
    document.querySelector('[data-overflow-menu]') ||
    document.querySelector('[data-model-switcher]')
  ) {
    return false
  }
  const overlays = document.querySelectorAll('[data-modal-overlay], [data-library-overlay]')
  const topOverlay = overlays.length > 0 ? overlays[overlays.length - 1] : null
  if (topOverlay && overlayEl && topOverlay !== overlayEl) {
    return false
  }
  return true
}

/**
 * Portaled centered Apple-style frosted sheet / alert shell with lightweight scrim,
 * smooth spring-like entry & exit, scroll-aware hairline dividers, ESC & ⌘↵ arbitration,
 * and full keyboard focus trapping.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  open,
  title,
  subtitle,
  onClose,
  widthClass,
  size = 'md',
  hideTitle = false,
  busy = false,
  footer,
  footerHint,
  onSubmitShortcut,
  variant = 'sheet',
  children
}) => {
  const titleId = useId()
  const overlayRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const { mounted, visible } = usePresence(open, 160)
  const [hasTopScroll, setHasTopScroll] = useState(false)
  const [hasBottomOverflow, setHasBottomOverflow] = useState(false)

  useFocusTrap(panelRef, open)

  const syncScrollEdges = useCallback((): void => {
    const el = bodyRef.current
    if (!el) {
      setHasTopScroll(false)
      setHasBottomOverflow(false)
      return
    }
    const top = el.scrollTop > 1
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight > 1
    setHasTopScroll((prev) => (prev === top ? prev : top))
    setHasBottomOverflow((prev) => (prev === bottom ? prev : bottom))
  }, [])

  useLayoutEffect(() => {
    if (!mounted) {
      setHasTopScroll(false)
      setHasBottomOverflow(false)
      return
    }
    syncScrollEdges()
    const el = bodyRef.current
    const contentEl = contentRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(syncScrollEdges)
    ro.observe(el)
    if (contentEl) ro.observe(contentEl)
    return () => ro.disconnect()
  }, [mounted, visible, syncScrollEdges])

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing) return

      if (event.key === 'Escape') {
        if (!isTopMostModal(overlayRef.current)) return
        if (busy) {
          event.preventDefault()
          return
        }
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }

      if (
        onSubmitShortcut &&
        event.key === 'Enter' &&
        (event.metaKey || event.ctrlKey)
      ) {
        if (!isTopMostModal(overlayRef.current)) return
        if (busy) {
          event.preventDefault()
          return
        }
        event.preventDefault()
        event.stopPropagation()
        onSubmitShortcut()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, busy, onClose, onSubmitShortcut])

  if (!mounted) return null

  const isAlert = variant === 'alert'
  const resolvedWidth = widthClass ?? SIZE_WIDTH_CLASS[isAlert ? 'alert' : size]
  const showFooter = !isAlert && Boolean(footer || footerHint)

  return createPortal(
    <div
      ref={overlayRef}
      data-modal-overlay={open ? '' : undefined}
      onMouseDown={(event) => {
        event.stopPropagation()
        if (!busy && event.target === event.currentTarget) {
          onClose()
        }
      }}
      style={{
        transition: visible ? 'opacity 200ms ease-out' : 'opacity 150ms ease-in'
      }}
      className={`fixed inset-0 z-50 grid place-items-center p-6 bg-black/[0.18] dark:bg-black/[0.45] ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        style={{
          transition: visible
            ? 'transform 340ms var(--ease-sheet), opacity 180ms ease-out'
            : 'transform 150ms var(--ease-exit), opacity 150ms ease-in'
        }}
        className={`ae-sheet ${resolvedWidth} max-w-[92vw] max-h-[calc(100dvh-48px)] flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100 outline-none ${
          visible
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 translate-y-2.5 scale-[0.965]'
        }`}
      >
        {isAlert ? (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : (
          <header
            className={`relative z-20 shrink-0 transition-shadow duration-150 ${
              hideTitle ? 'h-0' : 'px-6 pt-5 pb-1 pr-14'
            } ${hasTopScroll ? 'shadow-[0_1px_0_var(--ae-sheet-hairline)]' : ''}`}
          >
            <h2
              id={titleId}
              className={
                hideTitle
                  ? 'sr-only'
                  : 'text-[15px] font-semibold tracking-[-0.01em] truncate'
              }
            >
              {title}
            </h2>
            {!hideTitle && subtitle && (
              <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400 truncate">
                {subtitle}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                if (!busy) onClose()
              }}
              disabled={busy}
              aria-label="关闭"
              className={`absolute top-4 right-4 z-20 w-[22px] h-[22px] rounded-full grid place-items-center bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.13] text-zinc-500 dark:text-zinc-400 transition-colors disabled:opacity-40 ${
                hideTitle ? 'backdrop-blur-md' : ''
              }`}
            >
              <X className="w-3 h-3" strokeWidth={2.25} />
            </button>
          </header>
        )}

        <div
          ref={bodyRef}
          onScroll={syncScrollEdges}
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain selectable ${
            isAlert ? 'px-5 pt-6 pb-5' : hideTitle ? 'px-6 pt-5 pb-4' : 'px-6 py-4'
          }`}
        >
          <div ref={contentRef}>{children}</div>
        </div>

        {showFooter && (
          <footer
            className={`relative z-20 shrink-0 px-6 pt-2 pb-5 flex items-center justify-end gap-2 transition-shadow duration-150 ${
              hasBottomOverflow ? 'shadow-[0_-1px_0_var(--ae-sheet-hairline)]' : ''
            }`}
          >
            {footerHint && (
              <div className="mr-auto inline-flex items-center gap-1.5 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                {footerHint}
              </div>
            )}
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body
  )
}
