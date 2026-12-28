import type { MouseEvent, ReactNode } from 'react'
import { ExternalLink, FileUp, Folder, Maximize2, MessageSquareText, Plus, Star } from 'lucide-react'
import type { ClientProfile, Project } from '@shared/types'
import { openAssetFile, openAssetSource } from './assetActions'
import { AssetCover, KindBadge } from './AssetMedia'
import { CATEGORY_LABELS, DIVIDER, SURFACE_BASE, SURFACE_BORDER_DEFAULT, SURFACE_BORDER_PENDING } from './constants'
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

const quickButton = 'rounded-md bg-white/95 p-1.5 text-zinc-700 border border-black/[0.08] hover:bg-white dark:bg-[#17181B]/95 dark:text-zinc-200 dark:border-white/[0.1] dark:hover:bg-[#23252B]'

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
  const primaryClient = clients.find(({ id }) => item.linkedClientIds.includes(id))?.name
  const primaryProject = projects.find(({ id }) => item.linkedProjectIds.includes(id))?.name
  const preview = item.summaryNotes || item.highlights[0] || item.extractedExcerpt || (item.kind !== 'note' ? item.description : '')
  const canPreview = item.kind !== 'document' && assetCovers(item).length > 0
  const hasSource = httpUrl(item.sourceUrl)
  const hasFile = !pending && (item.attachment || (item.coverFileName && item.kind === 'image'))

  return (
    <article
      data-library-card={entry.key} tabIndex={0} aria-label={`${item.title}${selected ? '，已选中' : ''}`}
      className={`group flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl outline-offset-2 transition-colors hover:border-[#225d4e]/50 focus-visible:outline-2 focus-visible:outline-[#225d4e] dark:focus-visible:outline-emerald-400 ${SURFACE_BASE} ${pending ? SURFACE_BORDER_PENDING : SURFACE_BORDER_DEFAULT} ${selected ? 'ring-1 ring-[#225d4e] dark:ring-emerald-400' : ''}`}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || event.key !== 'Enter') return
        event.preventDefault()
        onSelect()
      }}
    >
      {/* Taller, Breathing Visual Cover */}
      <div className="relative h-40 shrink-0">
        <AssetCover item={item} card />
        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
          <div className="rounded-md bg-white/95 dark:bg-[#17181B]/95"><KindBadge kind={item.kind} /></div>
          {pending && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">待沉淀</span>}
        </div>
        <div className="absolute right-2.5 bottom-2.5 flex max-w-full flex-wrap justify-end gap-1">
          <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            {canPreview && <QuickButton label="查看大图" onClick={onImage}><Maximize2 className="size-3.5" /></QuickButton>}
            {hasSource && <QuickButton label="打开来源链接" onClick={() => void openAssetSource(item.sourceUrl)}><ExternalLink className="size-3.5" /></QuickButton>}
            {hasFile && <QuickButton label="打开原件" onClick={() => void openAssetFile(item)}><Folder className="size-3.5" /></QuickButton>}
          </div>
          {!pending && (
            <div className={item.isStarred ? '' : 'opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100'}>
              <QuickButton label="精选资产" onClick={onStar} pressed={item.isStarred}><Star className={`size-3.5 ${item.isStarred ? 'fill-amber-400 text-amber-500' : ''}`} /></QuickButton>
            </div>
          )}
        </div>
      </div>

      {/* Clean 3-Tier Body (zero tag pill soup) */}
      <div className="flex flex-1 flex-col gap-1.5 px-3.5 py-3">
        <h3 title={item.title} className="truncate text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 transition-colors">
          {item.title}
        </h3>
        <p className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
          {[item.brandName || primaryClient, CATEGORY_LABELS[item.category]].filter(Boolean).join(' · ')}
        </p>
        {preview && (
          <p className="line-clamp-2 break-words text-[12px] leading-relaxed text-zinc-600 dark:text-zinc-300 pt-0.5">
            {preview}
          </p>
        )}
      </div>

      {/* Clear, Always-Visible Interactive Footer */}
      <footer className={`flex min-h-9 items-center justify-between gap-2 border-t px-3.5 py-2 text-[11px] text-zinc-500 dark:text-zinc-400 ${DIVIDER}`}>
        <div className="flex min-w-0 items-center gap-2">
          {primaryProject ? (
            <span title={primaryProject} className="truncate max-w-[130px] text-zinc-400">
              {primaryProject}
            </span>
          ) : (
            <span className="text-zinc-400">个人资产</span>
          )}
          {item.thoughtLog.length > 0 && (
            <span title={`${item.thoughtLog.length} 条想法`} className="inline-flex shrink-0 items-center gap-0.5 text-zinc-400">
              <MessageSquareText className="size-3" />
              {item.thoughtLog.length}
            </span>
          )}
        </div>

        {pending ? (
          <button
            type="button"
            disabled={promoting}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-amber-700 hover:underline dark:text-amber-300"
            onClick={(event) => {
              event.stopPropagation()
              onPromote()
            }}
          >
            <FileUp className="size-3" />
            {promoting ? '沉淀中…' : '沉淀入库'}
          </button>
        ) : (
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-0.5 font-medium text-[#225d4e] hover:underline dark:text-emerald-300"
            onClick={(event) => {
              event.stopPropagation()
              onAddToProject()
            }}
          >
            <Plus className="size-3" />
            引入项目
          </button>
        )}
      </footer>
    </article>
  )
}
