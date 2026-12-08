import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { DIVIDER, ICON_BUTTON, SURFACE } from './constants'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  lightbox?: boolean
  wide?: boolean
  busy?: boolean
}

export function LibraryDialog({ title, onClose, children, lightbox, wide, busy }: Props) {
  const labelId = useId()
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = document.activeElement
    const frame = panel.current
    if (frame) (frame.querySelector<HTMLElement>('[data-autofocus]') ?? frame).focus()
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])

  return createPortal(
    <div
      data-library-overlay
      className={`fixed inset-0 flex items-center justify-center p-4 ${lightbox ? 'z-[60] bg-black/70 backdrop-blur-md' : 'z-50 bg-black/30 backdrop-blur-[2px]'}`}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}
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
        className={`flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-2xl shadow-2xl outline-none ${SURFACE} ${lightbox ? 'max-w-5xl' : wide ? 'max-w-4xl' : 'max-w-2xl'}`}
        onKeyDown={(event) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing) return
          if (event.key === 'Escape' && !document.querySelector('[data-library-popover]')) {
            event.preventDefault()
            event.stopPropagation()
            onClose()
          }
          if (event.key !== 'Tab') return
          const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"], summary'
          )).filter((element) => element.getClientRects().length > 0)
          const first = focusable[0]
          const last = focusable.at(-1)
          if (!first) {
            event.preventDefault()
          } else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
            event.preventDefault()
            last?.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }}
      >
        <header className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5 ${DIVIDER}`}>
          <h2 id={labelId} className="min-w-0 truncate text-sm font-semibold">{title}</h2>
          <button type="button" className={ICON_BUTTON} aria-label="关闭" disabled={busy} onClick={onClose}>
            <X className="size-4" />
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body
  )
}
