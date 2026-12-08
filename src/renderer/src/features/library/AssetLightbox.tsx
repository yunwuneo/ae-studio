import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'
import { ICON_BUTTON } from './constants'
import { LibraryDialog } from './LibraryDialog'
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

export function AssetLightbox({ images, activeKey, onChange, onClose }: Props) {
  const [failedSrcs, setFailedSrcs] = useState<string[]>([])
  const index = images.findIndex((image) => image.key === activeKey)
  const image = images[index]
  const move = (offset: number) => {
    if (images.length > 1) onChange(images[(index + offset + images.length) % images.length].key)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
      const interactive = document.activeElement?.closest('button, a, summary')
      if (event.key === 'Escape' || (event.code === 'Space' && !interactive)) {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        move(event.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!image) return null
  const source = image.sources.find((src) => isReferenceImageSource(src) && !failedSrcs.includes(src))
  return (
    <LibraryDialog title={image.title} onClose={onClose} lightbox>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-zinc-950">
        {source ? <img src={source} alt={image.title} referrerPolicy="no-referrer" draggable={false} className="max-h-[72vh] max-w-full object-contain" onError={() => setFailedSrcs((previous) => [...previous, source])} />
          : <p className="flex min-h-48 items-center gap-2 text-sm text-zinc-400"><ImageOff className="size-5" /> 图片暂时无法预览</p>}
      </div>
      {images.length > 1 && (
        <footer className="flex items-center justify-center gap-3 px-4 py-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <button type="button" className={ICON_BUTTON} aria-label="上一张" onClick={() => move(-1)}><ChevronLeft className="size-4" /></button>
          <span className="tabular-nums">{index + 1} / {images.length}</span>
          <button type="button" className={ICON_BUTTON} aria-label="下一张" onClick={() => move(1)}><ChevronRight className="size-4" /></button>
        </footer>
      )}
    </LibraryDialog>
  )
}
