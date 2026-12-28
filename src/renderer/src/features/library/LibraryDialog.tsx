import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useFocusTrap, useReducedMotion } from '../../components/ui/motion'
import { DIVIDER, ICON_BUTTON, SURFACE } from './constants'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  lightbox?: boolean
  wide?: boolean
  busy?: boolean
  variant?: 'sheet' | 'alert'
  hideTitle?: boolean
  footer?: ReactNode
  footerHint?: ReactNode
}

export function LibraryDialog({
  title,
  onClose,
  children,
  lightbox,
  wide,
  busy,
  variant = 'sheet',
  hideTitle = false,
  footer,
  footerHint
}: Props) {
  const labelId = useId()
  const overlayRef = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const [entered, setEntered] = useState(reduced)
  const [closing, setClosing] = useState(false)
  const timerRef = useRef<number | undefined>(undefined)

  useFocusTrap(panel, !closing)

  useEffect(() => {
    if (reduced) {
      setEntered(true)
      return
    }
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEntered(true))
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [reduced])

  useEffect(() => () => {
    window.clearTimeout(timerRef.current)
  }, [])

  const requestClose = useCallback(() => {
    if (busy || closing) return
    if (reduced) {
      onClose()
      return
    }
    setClosing(true)
    timerRef.current = window.setTimeout(() => {
      onClose()
    }, 150)
  }, [busy, closing, reduced, onClose])

  useEffect(() => {
    if (closing) return

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing || event.key !== 'Escape') return
      if (
        document.querySelector('[data-library-popover]') ||
        document.querySelector('[data-overflow-menu]') ||
        document.querySelector('[data-model-switcher]')
      ) {
        return
      }
      const overlays = document.querySelectorAll('[data-modal-overlay], [data-library-overlay]')
      const topOverlay = overlays.length > 0 ? overlays[overlays.length - 1] : null
      if (topOverlay && overlayRef.current && topOverlay !== overlayRef.current) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      requestClose()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [closing, requestClose])

  const visible = entered && !closing
  const isAlert = !lightbox && variant === 'alert'
  const showFooter = !lightbox && !isAlert && Boolean(footer || footerHint)

  return createPortal(
    <div
      ref={overlayRef}
      data-library-overlay={!closing ? '' : undefined}
      style={{
        transition: visible ? 'opacity 200ms ease-out' : 'opacity 150ms ease-in'
      }}
      className={`fixed inset-0 grid place-items-center p-6 ${
        lightbox
          ? 'z-[60] bg-black/80 backdrop-blur-sm'
          : 'z-50 bg-black/[0.18] dark:bg-black/[0.45]'
      } ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}
      onDragOver={(event) => { event.preventDefault(); event.stopPropagation() }}
      onDragEnter={(event) => event.stopPropagation()}
      onDragLeave={(event) => event.stopPropagation()}
      onDrop={(event) => { event.preventDefault(); event.stopPropagation() }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        tabIndex={-1}
        style={{
          transition: visible
            ? 'transform 340ms var(--ease-sheet), opacity 180ms ease-out'
            : 'transform 150ms var(--ease-exit), opacity 150ms ease-in'
        }}
        className={`flex max-h-[calc(100dvh-48px)] w-full flex-col overflow-hidden outline-none ${
          lightbox
            ? `rounded-xl max-w-5xl shadow-[0_16px_48px_rgba(0,0,0,0.12)] dark:shadow-[0_20px_54px_rgba(0,0,0,0.52)] ${SURFACE}`
            : `ae-sheet text-zinc-900 dark:text-zinc-100 ${
                isAlert ? 'max-w-[300px]' : wide ? 'max-w-[760px]' : 'max-w-[560px]'
              }`
        } ${
          visible
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 translate-y-2.5 scale-[0.965]'
        }`}
      >
        {lightbox ? (
          <header className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5 ${DIVIDER}`}>
            <h2 id={labelId} className="min-w-0 truncate text-sm font-semibold">{title}</h2>
            <button type="button" className={ICON_BUTTON} aria-label="关闭" disabled={busy} onClick={requestClose}>
              <X className="size-4" />
            </button>
          </header>
        ) : isAlert ? (
          <h2 id={labelId} className="sr-only">{title}</h2>
        ) : (
          <header
            className={`relative z-20 shrink-0 ${hideTitle ? 'h-0' : 'px-6 pt-5 pb-1 pr-14'}`}
          >
            <h2
              id={labelId}
              className={
                hideTitle
                  ? 'sr-only'
                  : 'min-w-0 truncate text-[15px] font-semibold tracking-[-0.01em]'
              }
            >
              {title}
            </h2>
            <button
              type="button"
              aria-label="关闭"
              disabled={busy}
              onClick={requestClose}
              className="absolute top-4 right-4 z-20 w-[22px] h-[22px] rounded-full grid place-items-center bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.13] text-zinc-500 dark:text-zinc-400 transition-colors disabled:opacity-40"
            >
              <X className="w-3 h-3" strokeWidth={2.25} />
            </button>
          </header>
        )}

        {children}

        {showFooter && (
          <footer className="relative z-20 shrink-0 px-6 pt-2 pb-5 flex items-center justify-end gap-2">
            {footerHint && (
              <div className="mr-auto inline-flex items-center gap-1.5 text-[11.5px] text-zinc-400 dark:text-zinc-500">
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
