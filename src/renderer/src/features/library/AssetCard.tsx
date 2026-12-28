import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { ExternalLink, FileUp, Folder, Maximize2, MessageSquareText, Plus, Star } from 'lucide-react'
import type { ClientProfile, Project } from '@shared/types'
import { useBecameTrue } from '../../components/ui/motion'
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
  highlighted?: boolean
  className?: string
  style?: CSSProperties
}

const quickButton =
  'ae-press inline-flex h-[26px] w-[26px] items-center justify-center rounded-md bg-white/95 text-zinc-700 border border-black/[0.08] hover:bg-white dark:bg-[#17181B]/95 dark:text-zinc-200 dark:border-white/[0.1] dark:hover:bg-[#23252B]'

function QuickButton({ label, onClick, children, pressed, disabled, className = '', style }: {
  label: string
  onClick: () => void
  children: ReactNode
  pressed?: boolean
  disabled?: boolean
  className?: string
  style?: CSSProperties
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      style={style}
      className={`${quickButton} ${className}`}
      onClick={(event: MouseEvent) => { event.stopPropagation(); onClick() }}
    >
      {children}
    </button>
  )
}

export function AssetCard({
  entry,
  selected,
  promoting,
  clients,
  projects,
  onSelect,
  onStar,
  onImage,
  onAddToProject,
  onPromote,
  highlighted = false,
  className = '',
  style
}: Props) {
  const { item, pending } = entry
  const primaryClient = clients.find(({ id }) => item.linkedClientIds.includes(id))?.name
  const primaryProject = projects.find(({ id }) => item.linkedProjectIds.includes(id))?.name
  const preview = item.summaryNotes || item.highlights[0] || item.extractedExcerpt || (item.kind !== 'note' ? item.description : '')
  const canPreview = item.kind !== 'document' && assetCovers(item).length > 0
  const hasSource = httpUrl(item.sourceUrl)
  const hasFile = !pending && (item.attachment || (item.coverFileName && item.kind === 'image'))
  const becameStarred = useBecameTrue(item.isStarred)
  const [starPopTick, setStarPopTick] = useState(0)
  const [unstarShrink, setUnstarShrink] = useState(false)

  useEffect(() => {
    if (becameStarred) {
      setStarPopTick((t) => t + 1)
      setUnstarShrink(false)
    }
  }, [becameStarred])

  const handleStarClick = () => {
    if (item.isStarred) {
      setUnstarShrink(true)
      window.setTimeout(() => setUnstarShrink(false), 140)
    } else {
      setUnstarShrink(false)
      setStarPopTick((t) => t + 1)
    }
    onStar()
  }

  const actions: Array<{ key: string; node: ReactNode }> = []
  if (canPreview) {
    actions.push({
      key: 'preview',
      node: (
        <QuickButton
          label="查看大图"
          onClick={onImage}
          className="ae-reveal"
          style={{ transitionDelay: `${actions.length * 30}ms` }}
        >
          <Maximize2 className="size-3.5" />
        </QuickButton>
      )
    })
  }
  if (hasSource) {
    actions.push({
      key: 'source',
      node: (
        <QuickButton
          label="打开来源链接"
          onClick={() => void openAssetSource(item.sourceUrl)}
          className="ae-reveal"
          style={{ transitionDelay: `${actions.length * 30}ms` }}
        >
          <ExternalLink className="size-3.5" />
        </QuickButton>
      )
    })
  }
  if (hasFile) {
    actions.push({
      key: 'file',
      node: (
        <QuickButton
          label="打开原件"
          onClick={() => void openAssetFile(item)}
          className="ae-reveal"
          style={{ transitionDelay: `${actions.length * 30}ms` }}
        >
          <Folder className="size-3.5" />
        </QuickButton>
      )
    })
  }

  return (
    <article
      data-library-card={entry.key}
      tabIndex={0}
      aria-selected={selected}
      aria-label={`${item.title}${selected ? '，已选中' : ''}`}
      style={style}
      className={`group relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl outline-offset-2 transition-colors duration-200 hover:border-[#225d4e]/55 dark:hover:border-emerald-400/50 focus-visible:outline-2 focus-visible:outline-[#225d4e] dark:focus-visible:outline-emerald-400 ${SURFACE_BASE} ${
        pending ? SURFACE_BORDER_PENDING : SURFACE_BORDER_DEFAULT
      } ${selected ? 'ring-[1.5px] ring-[#225d4e] dark:ring-emerald-400' : ''} ${className}`}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || event.key !== 'Enter') return
        event.preventDefault()
        onSelect()
      }}
    >
      {/* Contracting highlight ring for newly captured asset */}
      {highlighted && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 rounded-xl ring-2 ring-[#225d4e] dark:ring-emerald-400 transition-all duration-[900ms] ease-out animate-[ae-scrim-in_900ms_ease-out_reverse_both]"
        />
      )}

      {/* Optical-zoom Visual Cover */}
      <div className="ae-media-zoom relative h-40 shrink-0 overflow-hidden">
        <AssetCover item={item} card />
        {(item.kind !== 'image' || pending) && (
          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
            {item.kind !== 'image' && (
              <div className="rounded-md bg-white/95 dark:bg-[#17181B]/95 border border-black/[0.06] dark:border-white/[0.08]">
                <KindBadge kind={item.kind} />
              </div>
            )}
            {pending && (
              <span className="rounded-md bg-amber-100/95 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-950/95 dark:text-amber-200">
                待沉淀
              </span>
            )}
          </div>
        )}
        <div className="absolute right-2.5 bottom-2.5 flex max-w-full flex-wrap justify-end gap-1">
          {actions.map((action) => (
            <span key={action.key}>{action.node}</span>
          ))}
          {!pending && (
            <div className={`relative ${item.isStarred ? '' : 'ae-reveal'}`} style={item.isStarred ? undefined : { transitionDelay: `${Math.min(actions.length, 2) * 30}ms` }}>
              {starPopTick > 0 && item.isStarred && (
                <span
                  key={`ping-${starPopTick}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-md ring-2 ring-amber-400/35 ae-ping-once"
                />
              )}
              <QuickButton label="精选资产" onClick={handleStarClick} pressed={item.isStarred}>
                <Star
                  key={`star-${starPopTick}-${item.isStarred ? 'on' : 'off'}`}
                  className={`size-3.5 transition-transform duration-120 ${
                    item.isStarred
                      ? `fill-amber-400 text-amber-500 ${starPopTick > 0 ? 'ae-star-pop' : ''}`
                      : unstarShrink
                        ? 'scale-75'
                        : ''
                  }`}
                />
              </QuickButton>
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
            <span title={primaryProject} className="truncate max-w-[130px] text-zinc-500 dark:text-zinc-400">
              {primaryProject}
            </span>
          ) : (
            <span className="text-zinc-500 dark:text-zinc-400">个人资产</span>
          )}
          {item.thoughtLog.length > 0 && (
            <span title={`${item.thoughtLog.length} 条想法`} className="inline-flex shrink-0 items-center gap-0.5 tabular-nums text-zinc-500 dark:text-zinc-400">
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
            className="inline-flex shrink-0 items-center gap-0.5 font-medium text-zinc-500 dark:text-zinc-400 group-hover:text-[#225d4e] group-focus-within:text-[#225d4e] dark:group-hover:text-emerald-300 dark:group-focus-within:text-emerald-300 hover:underline transition-colors duration-150"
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
