import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, ImageOff, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useFocusTrap, useReducedMotion } from '../../components/ui/motion'
import { isReferenceImageSource } from './libraryModel'

export interface LightboxImage {
  key: string
  title: string
  sources: string[]
}

interface Props {
  images: LightboxImage[]
  activeKey: string
  onChange: (key: string) => void
  onClose: () => void
}

function getCardImageRect(key: string): DOMRect | null {
  try {
    const img = document.querySelector<HTMLImageElement>(
      `[data-library-card="${CSS.escape(key)}"] img`
    )
    if (!img) return null
    const rect = img.getBoundingClientRect()
    if (rect.width < 8 || rect.height < 8) return null
    const inView =
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth
    return inView ? rect : null
  } catch {
    return null
  }
}

export function AssetLightbox({ images, activeKey, onChange, onClose }: Props) {
  const reduced = useReducedMotion()
  const overlayRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const hasPlayedOpenFlip = useRef(false)
  const closingRef = useRef(false)
  const closeTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
    }
  }, [])

  const [failedSrcs, setFailedSrcs] = useState<string[]>([])
  const [closing, setClosing] = useState(false)
  const [scrimVisible, setScrimVisible] = useState(reduced)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [zoomed, setZoomed] = useState(false)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  useFocusTrap(overlayRef, !closing)

  const index = images.findIndex((image) => image.key === activeKey)
  const image = images[index]
  const source = image?.sources.find((src) => isReferenceImageSource(src) && !failedSrcs.includes(src))

  // Reset zoom/pan on slide change
  useEffect(() => {
    setZoomed(false)
    setPan({ x: 0, y: 0 })
  }, [activeKey])

  // Silently preload adjacent images (±1)
  useEffect(() => {
    if (images.length <= 1 || index < 0) return
    const neighbors = [
      images[(index - 1 + images.length) % images.length],
      images[(index + 1) % images.length]
    ]
    for (const neighbor of neighbors) {
      const nextSrc = neighbor?.sources.find((src) => isReferenceImageSource(src))
      if (!nextSrc) continue
      const preload = new window.Image()
      preload.referrerPolicy = 'no-referrer'
      preload.src = nextSrc
    }
  }, [images, index])

  // Open scrim fade
  useEffect(() => {
    if (reduced) {
      setScrimVisible(true)
      return
    }
    const raf = requestAnimationFrame(() => setScrimVisible(true))
    return () => cancelAnimationFrame(raf)
  }, [reduced])

  // Open FLIP optical zoom from card cover thumbnail
  useLayoutEffect(() => {
    if (hasPlayedOpenFlip.current || !source) return
    const imgEl = imgRef.current
    if (!imgEl) return
    hasPlayedOpenFlip.current = true
    if (reduced) return

    const origin = getCardImageRect(activeKey)
    if (!origin) return
    const target = imgEl.getBoundingClientRect()
    if (target.width < 8 || target.height < 8) return

    const dx = origin.left + origin.width / 2 - (target.left + target.width / 2)
    const dy = origin.top + origin.height / 2 - (target.top + target.height / 2)
    const sx = origin.width / target.width
    const sy = origin.height / target.height

    imgEl.style.transition = 'none'
    imgEl.style.transformOrigin = 'center center'
    imgEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`
    imgEl.style.opacity = '0.88'
    void imgEl.offsetHeight

    imgEl.style.transition = 'transform 300ms var(--ease-out-expo), opacity 180ms ease-out'
    imgEl.style.transform = 'translate3d(0, 0, 0) scale(1)'
    imgEl.style.opacity = '1'
    const cleanup = window.setTimeout(() => {
      if (imgEl) {
        imgEl.style.transition = ''
        imgEl.style.transform = ''
        imgEl.style.opacity = ''
      }
    }, 320)
    return () => window.clearTimeout(cleanup)
  }, [activeKey, source, reduced])

  const requestClose = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setClosing(true)
    setScrimVisible(false)

    if (reduced) {
      onClose()
      return
    }

    const imgEl = imgRef.current
    const dest = imgEl && !zoomed ? getCardImageRect(activeKey) : null
    if (imgEl && dest) {
      const current = imgEl.getBoundingClientRect()
      if (current.width >= 8 && current.height >= 8) {
        const dx = dest.left + dest.width / 2 - (current.left + current.width / 2)
        const dy = dest.top + dest.height / 2 - (current.top + current.height / 2)
        const sx = dest.width / current.width
        const sy = dest.height / current.height
        imgEl.style.transition = 'transform 220ms var(--ease-out-expo), opacity 180ms ease-out'
        imgEl.style.transformOrigin = 'center center'
        imgEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`
        imgEl.style.opacity = '0.35'
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null
          onClose()
        }, 230)
        return
      }
    }

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      onClose()
    }, 180)
  }, [activeKey, onClose, reduced, zoomed])

  const move = useCallback((offset: 1 | -1) => {
    if (images.length <= 1 || index < 0) return
    setDirection(offset)
    onChange(images[(index + offset + images.length) % images.length].key)
  }, [images, index, onChange])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
      const interactive = document.activeElement?.closest('button, a, summary')
      if (event.key === 'Escape' || (event.code === 'Space' && !interactive)) {
        event.preventDefault()
        if (event.key === 'Escape') event.stopPropagation()
        requestClose()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        move(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        move(1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [move, requestClose])

  if (!image) return null

  const toggleZoom = () => {
    if (!source) return
    if (zoomed) {
      setZoomed(false)
      setPan({ x: 0, y: 0 })
    } else {
      setZoomed(true)
    }
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (!zoomed) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { startX: event.clientX, startY: event.clientY, originX: pan.x, originY: pan.y }
    setIsDragging(true)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLImageElement>) => {
    const drag = dragRef.current
    if (!drag) return
    setPan({
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY)
    })
  }

  const handlePointerUp = () => {
    dragRef.current = null
    setIsDragging(false)
  }

  const enterStyle =
    hasPlayedOpenFlip.current && !closing
      ? ({ '--ae-enter-x': `${direction * 16}px`, '--ae-enter-y': '0px' } as React.CSSProperties)
      : undefined

  return createPortal(
    <div
      ref={overlayRef}
      data-library-overlay
      role="dialog"
      aria-modal="true"
      aria-label={image.title}
      tabIndex={-1}
      style={{
        transition: 'opacity 200ms ease'
      }}
      className={`fixed inset-0 z-[60] flex flex-col bg-black/80 backdrop-blur-sm outline-none ${
        scrimVisible ? 'opacity-100' : 'opacity-0'
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose()
      }}
      onDragOver={(event) => { event.preventDefault(); event.stopPropagation() }}
      onDrop={(event) => { event.preventDefault(); event.stopPropagation() }}
    >
      {/* Centered Image Viewport */}
      <div
        className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-6 sm:p-10"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) requestClose()
        }}
      >
        {source ? (
          <img
            ref={imgRef}
            key={image.key}
            src={source}
            alt={image.title}
            referrerPolicy="no-referrer"
            draggable={false}
            onDoubleClick={toggleZoom}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onError={() => setFailedSrcs((previous) => [...previous, source])}
            style={
              zoomed
                ? {
                    transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(1)`,
                    transition: isDragging ? 'none' : 'transform 220ms var(--ease-out-expo)'
                  }
                : enterStyle
            }
            className={`select-none rounded-md shadow-[0_20px_60px_rgba(0,0,0,0.45)] ${
              zoomed
                ? `max-w-none max-h-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`
                : 'max-h-[calc(100dvh-7.5rem)] max-w-[92vw] object-contain cursor-zoom-in'
            } ${hasPlayedOpenFlip.current && !closing && !zoomed ? 'ae-enter' : ''}`}
          />
        ) : (
          <p className="flex min-h-48 items-center gap-2 text-sm text-zinc-300">
            <ImageOff className="size-5" /> 图片暂时无法预览
          </p>
        )}
      </div>

      {/* Clean Solid Bottom Control Bar (Zero Gradient) */}
      <footer className="shrink-0 flex justify-center px-4 pb-4">
        <div className="inline-flex max-w-full items-center gap-2 rounded-full bg-black/45 px-3.5 py-1.5 text-xs text-zinc-100 border border-white/[0.12]">
          <span className="truncate max-w-[280px] sm:max-w-[380px] font-medium" title={image.title}>
            {image.title}
          </span>

          {images.length > 1 && (
            <>
              <span className="text-white/30">·</span>
              <span className="tabular-nums text-zinc-300 shrink-0">
                {index + 1} / {images.length}
              </span>
              <div className="flex items-center gap-0.5 ml-1">
                <button
                  type="button"
                  aria-label="上一张"
                  onClick={() => move(-1)}
                  className="ae-press inline-flex size-6 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.14]"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="下一张"
                  onClick={() => move(1)}
                  className="ae-press inline-flex size-6 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.14]"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </>
          )}

          {source && (
            <button
              type="button"
              aria-label={zoomed ? '适应窗口' : '放大查看 1:1'}
              title={zoomed ? '适应窗口 (双击)' : '1:1 放大 (双击)'}
              onClick={toggleZoom}
              className="ae-press inline-flex size-6 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.14]"
            >
              {zoomed ? <ZoomOut className="size-3.5" /> : <ZoomIn className="size-3.5" />}
            </button>
          )}

          <span className="h-3.5 w-px bg-white/[0.16] mx-0.5" />

          <button
            type="button"
            aria-label="关闭灯箱"
            onClick={requestClose}
            className="ae-press inline-flex size-6 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.14]"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </footer>
    </div>,
    document.body
  )
}
