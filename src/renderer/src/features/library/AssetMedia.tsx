import { useState } from 'react'
import { FileText, Globe2, Image, Quote } from 'lucide-react'
import type { LibraryItem } from '@shared/types'
import { ASSET_KINDS, documentFormat, NOTE_COLORS, noteColor, type NoteColor } from './constants'
import { assetCovers } from './libraryModel'

export function KindBadge({ kind }: { kind: LibraryItem['kind'] }) {
  const { icon: Icon, label, tone } = ASSET_KINDS[kind]
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${tone}`}><Icon className="size-3" />{label}</span>
}

export function ColorPicker({ value, onChange }: { value?: string; onChange: (color: NoteColor) => void }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label="纸卡色标">
      {(Object.keys(NOTE_COLORS) as NoteColor[]).map((color) => (
        <button
          key={color}
          type="button"
          title={NOTE_COLORS[color].label}
          aria-label={NOTE_COLORS[color].label}
          aria-pressed={noteColor(value) === color}
          className={`size-4 rounded-full ${NOTE_COLORS[color].dot} ${noteColor(value) === color ? 'ring-1 ring-zinc-600 ring-offset-2 dark:ring-zinc-200 dark:ring-offset-[#1C1D22]' : ''}`}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  )
}

export function AssetCover({ item, compact = false, card = false }: { item: LibraryItem; compact?: boolean; card?: boolean }) {
  const [failedSrcs, setFailedSrcs] = useState<string[]>([])
  const src = assetCovers(item).find((candidate) => !failedSrcs.includes(candidate))
  const format = documentFormat(item.attachment?.ext)

  if (item.kind === 'document') {
    return (
      <span className={`flex h-full items-center gap-3 overflow-hidden ${compact ? 'justify-center' : 'px-4'} ${format.tone}`}>
        <span className="flex shrink-0 flex-col items-center gap-0.5">
          <FileText className={compact ? 'size-5' : 'size-7'} />
          <span className="text-[10px] font-semibold">{format.label}</span>
        </span>
        {!compact && <span className="min-w-0 truncate text-xs">{item.attachment?.originalFileName || item.sourceName || '原始文档'}</span>}
      </span>
    )
  }
  if (src) return (
    <img
      src={src}
      alt=""
      draggable={false}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover"
      onError={() => setFailedSrcs((previous) => [...previous, src])}
    />
  )

  if (item.kind === 'note') return (
    <span className={`flex h-full gap-2 overflow-hidden ${compact ? 'items-center justify-center' : card ? 'items-start px-3.5 pt-9 pb-3' : 'items-start p-3'} ${NOTE_COLORS[noteColor(item.accentGradient)].paper}`}>
      <Quote className="size-5 shrink-0 opacity-75" />
      {!compact && <span className="line-clamp-3 min-w-0 whitespace-pre-wrap break-words text-xs leading-relaxed">{item.description || item.summaryNotes || item.highlights[0]}</span>}
    </span>
  )

  const Icon = item.kind === 'web_link' ? Globe2 : Image
  return (
    <span className={`flex h-full items-center justify-center gap-2 ${ASSET_KINDS[item.kind].tone}`}>
      <Icon className={compact ? 'size-5' : 'size-7'} />
      {!compact && item.sourceName && <span className="max-w-[65%] truncate text-xs">{item.sourceName}</span>}
    </span>
  )
}
