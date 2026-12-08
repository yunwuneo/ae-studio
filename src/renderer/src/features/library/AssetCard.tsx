import type { MouseEvent, ReactNode } from 'react'
import { Building2, ExternalLink, FileUp, Folder, Maximize2, MessageSquareText, NotebookPen, Plus, Star } from 'lucide-react'
import type { ClientProfile, Project } from '@shared/types'
import { openAssetFile, openAssetSource } from './assetActions'
import { AssetCover, KindBadge } from './AssetMedia'
import { CATEGORY_LABELS, CHIP, DIVIDER, SURFACE_BASE, SURFACE_BORDER_DEFAULT, SURFACE_BORDER_PENDING } from './constants'
import { assetCovers, httpUrl, type LibraryEntry } from './libraryModel'

interface Props {
  entry: LibraryEntry
  selected: boolean
  promoting: boolean
  clients: ClientProfile[]
  projects: Project[]
  onSelect: () => void
  onStar: () => void
  onImage: () => void
  onAddToProject: () => void
  onPromote: () => void
}

const quickButton = 'rounded-md bg-white/95 p-1.5 text-zinc-700 shadow-sm hover:bg-white dark:bg-[#1C1D22]/95 dark:text-zinc-200 dark:hover:bg-[#26272C]'

function QuickButton({ label, onClick, children, pressed, disabled }: {
  label: string
  onClick: () => void
  children: ReactNode
  pressed?: boolean
  disabled?: boolean
}) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} className={quickButton}
      onClick={(event: MouseEvent) => { event.stopPropagation(); onClick() }}>
      {children}
    </button>
  )
}

export function AssetCard({ entry, selected, promoting, clients, projects, onSelect, onStar, onImage, onAddToProject, onPromote }: Props) {
  const { item, pending } = entry
  const names = clients.filter(({ id }) => item.linkedClientIds.includes(id)).map(({ name }) => name)
  const links = projects.filter(({ id }) => item.linkedProjectIds.includes(id)).map(({ name }) => name)
  const preview = item.summaryNotes || item.highlights[0] || item.extractedExcerpt || (item.kind !== 'note' ? item.description : '')
  const canPreview = item.kind !== 'document' && assetCovers(item).length > 0
  const hasSource = httpUrl(item.sourceUrl)
  const hasFile = !pending && (item.attachment || (item.coverFileName && item.kind === 'image'))

  return (
    <article
      data-library-card={entry.key} tabIndex={0} aria-label={`${item.title}${selected ? '，已选中' : ''}`}
      className={`group flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl shadow-xs outline-offset-2 transition-shadow hover:shadow-sm focus-visible:outline-2 focus-visible:outline-[#225d4e] dark:focus-visible:outline-emerald-400 ${SURFACE_BASE} ${pending ? SURFACE_BORDER_PENDING : SURFACE_BORDER_DEFAULT} ${selected ? 'ring-2 ring-[#225d4e]/60 dark:ring-emerald-400/70' : ''}`}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || event.key !== 'Enter') return
        event.preventDefault()
        onSelect()
      }}
    >
      <div className="relative h-32 shrink-0">
        <AssetCover item={item} card />
        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          <div className="rounded-md bg-white/95 dark:bg-[#1C1D22]/95"><KindBadge kind={item.kind} /></div>
          {pending && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">待沉淀</span>}
        </div>
        <div className="absolute right-2 bottom-2 flex max-w-full flex-wrap justify-end gap-1">
          <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            {canPreview && <QuickButton label="查看大图" onClick={onImage}><Maximize2 className="size-3.5" /></QuickButton>}
            {hasSource && <QuickButton label="打开来源链接" onClick={() => void openAssetSource(item.sourceUrl)}><ExternalLink className="size-3.5" /></QuickButton>}
            {hasFile && <QuickButton label="打开原件" onClick={() => void openAssetFile(item)}><Folder className="size-3.5" /></QuickButton>}
            {pending
              ? <QuickButton label={promoting ? '沉淀中…' : '沉淀到个人库'} onClick={onPromote} disabled={promoting}><FileUp className="size-3.5" /></QuickButton>
              : <QuickButton label="引入到项目" onClick={onAddToProject}><Plus className="size-3.5" /></QuickButton>}
          </div>
          {!pending && (
            <div className={item.isStarred ? '' : 'opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100'}>
              <QuickButton label="精选资产" onClick={onStar} pressed={item.isStarred}><Star className={`size-3.5 ${item.isStarred ? 'fill-amber-400 text-amber-500' : ''}`} /></QuickButton>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 px-3 py-2.5">
        <h3 title={item.title} className="truncate text-[13px] font-semibold">{item.title}</h3>
        <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{[item.brandName, CATEGORY_LABELS[item.category]].filter(Boolean).join(' · ')}</p>
        {preview && <p className="line-clamp-2 break-words text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">{preview}</p>}
        {item.tags.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-1 pt-1">
            {item.tags.slice(0, 3).map((tag, index) => <span key={index} className={CHIP}><span className="max-w-28 truncate">{tag}</span></span>)}
            {item.tags.length > 3 && <span className={CHIP}>+{item.tags.length - 3}</span>}
          </div>
        )}
      </div>

      <footer className={`flex min-h-8 items-center gap-2 border-t px-3 py-1.5 text-[10px] text-zinc-500 dark:text-zinc-400 ${DIVIDER}`}>
        <div className="flex min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-0.5">
          {names.length > 0 && <span title={names.join('、')} className="flex min-w-0 items-center gap-0.5"><Building2 className="size-3 shrink-0" /><span className="truncate">{names[0]}{names.length > 1 ? ` +${names.length - 1}` : ''}</span></span>}
          {links.length > 0 && <span title={links.join('、')} className="flex min-w-0 items-center gap-0.5"><Folder className="size-3 shrink-0" /><span className="truncate">{links[0]}{links.length > 1 ? ` +${links.length - 1}` : ''}</span></span>}
        </div>
        {item.summaryNotes.trim() && <span title="有核心批注" className="flex shrink-0 items-center gap-0.5"><NotebookPen className="size-3" />1</span>}
        {item.thoughtLog.length > 0 && <span title={`${item.thoughtLog.length} 条想法`} className="flex shrink-0 items-center gap-0.5"><MessageSquareText className="size-3" />{item.thoughtLog.length}</span>}
        {pending && <button type="button" disabled={promoting} className="shrink-0 font-medium text-amber-800 hover:underline dark:text-amber-300" onClick={(event) => { event.stopPropagation(); onPromote() }}>{promoting ? '沉淀中…' : '沉淀入库'}</button>}
      </footer>
    </article>
  )
}
