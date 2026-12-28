import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Bookmark, Check, ChevronsUpDown, Loader2, Search, Star } from 'lucide-react'
import type { LibraryCategory, LibraryItem, LibraryItemKind, Project } from '@shared/types'
import { SHEET_BTN_PRIMARY, SHEET_BTN_SECONDARY } from '../../components/ui/sheetButtons'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { CategoryOptions } from './AssetFields'
import { AssetCover, KindBadge } from './AssetMedia'
import { notifyError } from './capture'
import { ASSET_KINDS, CATEGORY_LABELS, CHIP_ACTIVE, CHIP_BASE } from './constants'
import { LibraryDialog } from './LibraryDialog'
import { matchesAsset } from './libraryModel'
import { ProjectZoneSelect } from './ProjectZoneSelect'

export function LibraryPickerModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const { libraryItems, addLibraryItemToProject, notify } = useWorkspaceStore()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<LibraryItemKind | 'all'>('all')
  const [category, setCategory] = useState<LibraryCategory | 'all'>('all')
  const [onlyClient, setOnlyClient] = useState(false)
  const [starred, setStarred] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [zone, setZone] = useState('')
  const [busy, setBusy] = useState(false)
  const [hasTopScroll, setHasTopScroll] = useState(false)
  const [hasBottomOverflow, setHasBottomOverflow] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  const added = new Set(project.references.flatMap(({ libraryItemId }) => libraryItemId ? [libraryItemId] : []))
  const sameClient = (item: LibraryItem) => Boolean(project.clientId && item.linkedClientIds.includes(project.clientId))
  const matching = libraryItems.filter((item) =>
    matchesAsset(item, query) && (kind === 'all' || item.kind === kind) &&
    (category === 'all' || item.category === category) && (!onlyClient || sameClient(item)) &&
    (!starred || item.isStarred)
  ).sort((a, b) => Number(b.isStarred) - Number(a.isStarred) || b.updatedAt.localeCompare(a.updatedAt))
  const groups = [
    { label: '同客户资产', items: matching.filter(sameClient) },
    { label: '个人库其他资产', items: matching.filter((item) => !sameClient(item)) }
  ]
  const ready = selected.filter((id) => !added.has(id) && libraryItems.some((item) => item.id === id))

  const syncScrollEdges = useCallback((): void => {
    const el = scrollRef.current
    if (!el) return
    const top = el.scrollTop > 1
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight > 1
    setHasTopScroll((prev) => (prev === top ? prev : top))
    setHasBottomOverflow((prev) => (prev === bottom ? prev : bottom))
  }, [])

  useLayoutEffect(() => {
    syncScrollEdges()
    const el = scrollRef.current
    const contentEl = contentRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(syncScrollEdges)
    ro.observe(el)
    if (contentEl) ro.observe(contentEl)
    return () => ro.disconnect()
  }, [syncScrollEdges, matching.length])

  function toggle(id: string): void {
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])
  }

  async function add(): Promise<void> {
    if (busy || !ready.length) return
    setBusy(true)
    const failed: string[] = []
    let firstError: unknown
    try {
      for (const id of ready) {
        try {
          await addLibraryItemToProject({ libraryItemId: id, projectId: project.id, linkedZone: zone })
        } catch (error) {
          failed.push(id)
          firstError ??= error
        }
      }
      const succeeded = ready.length - failed.length
      if (succeeded) notify(`已引入 ${succeeded} 项资产到项目灵感板`, 'success')
      if (!failed.length) onClose()
      else {
        setSelected(failed)
        notifyError(firstError, `${failed.length} 项资产引入失败`)
      }
    } finally {
      setBusy(false)
    }
  }

  const popupSelectClass =
    'h-8 rounded-full pl-3 pr-7 bg-black/[0.04] dark:bg-white/[0.07] hover:bg-black/[0.07] dark:hover:bg-white/[0.11] text-[12.5px] text-zinc-700 dark:text-zinc-200 appearance-none outline-none focus:ring-2 focus:ring-[#225d4e]/25 dark:focus:ring-[#5cb89e]/30 transition-colors cursor-default'
  const filterPillClass = (active: boolean) =>
    `ae-press h-8 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors ${
      active
        ? 'bg-[#225d4e]/10 text-[#225d4e] dark:bg-[#5cb89e]/15 dark:text-[#5cb89e]'
        : 'bg-black/[0.04] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.07] dark:hover:bg-white/[0.11]'
    }`

  return (
    <LibraryDialog title={`从资产库引入 · ${project.name}`} wide busy={busy} onClose={() => { if (!busy) onClose() }}>
      <div
        className={`relative z-10 flex shrink-0 flex-wrap items-center gap-2 px-6 pt-3 pb-2 transition-shadow duration-150 ${
          hasTopScroll ? 'shadow-[0_1px_0_var(--ae-sheet-hairline)]' : ''
        }`}
      >
        <label className="relative min-w-40 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
          <input
            data-autofocus
            className="h-8 w-full rounded-full bg-black/[0.05] dark:bg-white/[0.07] pl-8 pr-3 text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:ring-2 focus:ring-[#225d4e]/25 dark:focus:ring-[#5cb89e]/30 transition-shadow"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索个人资产…"
            aria-label="搜索个人资产"
          />
        </label>
        <span className="relative inline-flex items-center">
          <select className={popupSelectClass} value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} aria-label="资产形态">
            <option value="all">全部形态</option>
            {Object.entries(ASSET_KINDS).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
          </select>
          <ChevronsUpDown aria-hidden="true" className="pointer-events-none absolute right-2.5 size-3 text-zinc-400 dark:text-zinc-500" />
        </span>
        <span className="relative inline-flex items-center">
          <select className={popupSelectClass} value={category} onChange={(event) => setCategory(event.target.value as typeof category)} aria-label="业务分类">
            <CategoryOptions all />
          </select>
          <ChevronsUpDown aria-hidden="true" className="pointer-events-none absolute right-2.5 size-3 text-zinc-400 dark:text-zinc-500" />
        </span>
        {project.clientId && (
          <button type="button" aria-pressed={onlyClient} className={filterPillClass(onlyClient)} onClick={() => setOnlyClient(!onlyClient)}>
            仅看同客户
          </button>
        )}
        <button type="button" aria-pressed={starred} className={filterPillClass(starred)} onClick={() => setStarred(!starred)}>
          <Star className={`size-3.5 ${starred ? 'fill-amber-400 text-amber-500' : ''}`} />
          精选
        </button>
      </div>

      <div
        ref={scrollRef}
        onScroll={syncScrollEdges}
        className="@container/picker min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-3"
      >
        <div ref={contentRef}>
          {groups.filter(({ items }) => items.length).map(({ label, items }) => (
            <section key={label} className="mb-5 space-y-2 last:mb-0">
              <h3 className="px-2 text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                {label} <span className="tabular-nums text-zinc-400 dark:text-zinc-500">{items.length}</span>
              </h3>
              <div className="grid grid-cols-1 gap-1.5 @[440px]/picker:grid-cols-2 @[680px]/picker:grid-cols-3">
                {items.map((item) => {
                  const exists = added.has(item.id)
                  const checked = selected.includes(item.id) && !exists
                  return (
                    <label
                      key={item.id}
                      className={`group flex min-w-0 items-start gap-2.5 rounded-[12px] p-2 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#225d4e]/35 dark:has-[:focus-visible]:ring-[#5cb89e]/40 ${
                        exists
                          ? 'opacity-55'
                          : checked
                            ? 'cursor-pointer bg-[#225d4e]/[0.07] dark:bg-[#5cb89e]/[0.10]'
                            : 'cursor-pointer hover:bg-black/[0.035] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[9px]">
                        <AssetCover item={item} compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100" title={item.title}>{item.title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                          {[item.brandName, CATEGORY_LABELS[item.category]].filter(Boolean).join(' · ')}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <KindBadge kind={item.kind} />
                          {sameClient(item) && <span className={`${CHIP_BASE} ${CHIP_ACTIVE} py-0.5`}>同客户</span>}
                          {exists && (
                            <span className="text-[10.5px] text-zinc-500 dark:text-zinc-400">已引入</span>
                          )}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        className="sr-only"
                        disabled={exists || busy}
                        checked={checked || exists}
                        onChange={() => toggle(item.id)}
                        aria-label={item.title}
                      />
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full transition-colors ${
                          exists
                            ? 'bg-black/[0.08] dark:bg-white/[0.12] text-zinc-500 dark:text-zinc-400'
                            : checked
                              ? 'bg-[var(--ae-meter-fill)] text-white dark:text-[#111214]'
                              : 'ring-1 ring-inset ring-black/20 dark:ring-white/25 group-hover:ring-black/35 dark:group-hover:ring-white/40'
                        }`}
                      >
                        {checked && <Check className="size-3 ae-check-pop" strokeWidth={3} />}
                        {exists && <Check className="size-3" strokeWidth={2.75} />}
                      </span>
                    </label>
                  )
                })}
              </div>
            </section>
          ))}
          {!matching.length && (
            <div className="grid place-items-center gap-2 py-12 text-[12.5px] text-zinc-500 dark:text-zinc-400">
              <Bookmark className="size-6 opacity-50" />
              {libraryItems.length ? '没有符合筛选条件的资产' : '个人资产库暂时为空'}
            </div>
          )}
        </div>
      </div>

      <footer
        className={`relative z-10 flex shrink-0 flex-wrap items-center gap-2 px-6 pt-2 pb-5 transition-shadow duration-150 ${
          hasBottomOverflow ? 'shadow-[0_-1px_0_var(--ae-sheet-hairline)]' : ''
        }`}
      >
        <span className="mr-auto text-[12.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
          已选 {ready.length} 项
        </span>
        <div className="w-44">
          <ProjectZoneSelect project={project} value={zone} onChange={setZone} disabled={busy} />
        </div>
        <button type="button" className={SHEET_BTN_SECONDARY} disabled={busy} onClick={onClose}>
          取消
        </button>
        <button type="button" className={SHEET_BTN_PRIMARY} disabled={busy || !ready.length} onClick={() => void add()}>
          {busy && <Loader2 className="size-3.5 animate-spin" />}
          {busy ? '引入中…' : '引入所选资产'}
        </button>
      </footer>
    </LibraryDialog>
  )
}
