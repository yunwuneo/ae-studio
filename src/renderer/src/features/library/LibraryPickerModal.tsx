import { useState } from 'react'
import { Bookmark, Check, Loader2, Search, Star } from 'lucide-react'
import type { LibraryCategory, LibraryItem, LibraryItemKind, Project } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { CategoryOptions } from './AssetFields'
import { AssetCover, KindBadge } from './AssetMedia'
import { notifyError } from './capture'
import { ASSET_KINDS, BUTTON, BUTTON_ACTIVE, BUTTON_BASE, BUTTON_IDLE, CATEGORY_LABELS, CHIP_ACTIVE, CHIP_BASE, DIVIDER, INPUT, INPUT_BASE, PRIMARY, SURFACE } from './constants'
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

  return (
    <LibraryDialog title={`从资产库引入 · ${project.name}`} wide busy={busy} onClose={() => { if (!busy) onClose() }}>
      <div className={`flex shrink-0 flex-wrap gap-2 border-b p-3 ${DIVIDER}`}>
        <label className="relative min-w-36 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-500 dark:text-zinc-400" />
          <input data-autofocus className={`${INPUT_BASE} w-full py-1.5 pr-2.5 pl-7 text-xs`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索个人资产…" aria-label="搜索个人资产" />
        </label>
        <select className={INPUT} value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} aria-label="资产形态">
          <option value="all">全部形态</option>
          {Object.entries(ASSET_KINDS).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
        </select>
        <select className={INPUT} value={category} onChange={(event) => setCategory(event.target.value as typeof category)} aria-label="业务分类"><CategoryOptions all /></select>
        {project.clientId && <button type="button" aria-pressed={onlyClient} className={`${BUTTON_BASE} ${onlyClient ? BUTTON_ACTIVE : BUTTON_IDLE}`} onClick={() => setOnlyClient(!onlyClient)}>仅看同客户</button>}
        <button type="button" aria-pressed={starred} className={`${BUTTON_BASE} ${starred ? BUTTON_ACTIVE : BUTTON_IDLE}`} onClick={() => setStarred(!starred)}><Star className={`size-3.5 ${starred ? 'fill-amber-400 text-amber-500' : ''}`} />精选</button>
      </div>

      <div className="@container/picker min-h-0 flex-1 overflow-y-auto p-4">
        {groups.filter(({ items }) => items.length).map(({ label, items }) => (
          <section key={label} className="mb-4 space-y-2 last:mb-0">
            <h3 className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">{label} <span className="font-normal text-zinc-500 dark:text-zinc-400">{items.length}</span></h3>
            <div className="grid grid-cols-1 gap-2 @[440px]/picker:grid-cols-2 @[690px]/picker:grid-cols-3">
              {items.map((item) => {
                const exists = added.has(item.id)
                const checked = selected.includes(item.id) && !exists
                return (
                  <label key={item.id} className={`flex min-w-0 items-start gap-2 rounded-xl p-2 ${SURFACE} ${exists ? 'opacity-65' : 'cursor-pointer hover:border-[#225d4e]/50 dark:hover:border-emerald-300/50'} ${checked ? 'ring-1 ring-[#225d4e]/70 dark:ring-emerald-400/70' : ''}`}>
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg"><AssetCover item={item} compact /></div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold" title={item.title}>{item.title}</p>
                      <p className="mt-0.5 truncate text-[10px] text-zinc-500 dark:text-zinc-400">{[item.brandName, CATEGORY_LABELS[item.category]].filter(Boolean).join(' · ')}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <KindBadge kind={item.kind} />
                        {sameClient(item) && <span className={`${CHIP_BASE} ${CHIP_ACTIVE} py-0.5`}>同客户</span>}
                        {exists && <span className="inline-flex items-center gap-0.5 text-[10px] text-[#225d4e] dark:text-emerald-300">已在当前项目 <Check className="size-3" /></span>}
                      </div>
                    </div>
                    <input type="checkbox" className="mt-1 size-3.5 shrink-0 accent-[#225d4e]" disabled={exists || busy} checked={checked || exists} onChange={() => toggle(item.id)} aria-label={item.title} />
                  </label>
                )
              })}
            </div>
          </section>
        ))}
        {!matching.length && <div className="grid place-items-center gap-2 py-12 text-xs text-zinc-500 dark:text-zinc-400"><Bookmark className="size-6 opacity-60" />{libraryItems.length ? '没有符合筛选条件的资产' : '个人资产库暂时为空'}</div>}
      </div>

      <footer className={`flex shrink-0 flex-wrap items-center gap-2 border-t p-3 ${DIVIDER}`}>
        <span className="mr-auto text-xs text-zinc-500 dark:text-zinc-400">{ready.length} 项已选择</span>
        <div className="w-44"><ProjectZoneSelect project={project} value={zone} onChange={setZone} disabled={busy} /></div>
        <button type="button" className={BUTTON} disabled={busy} onClick={onClose}>取消</button>
        <button type="button" className={PRIMARY} disabled={busy || !ready.length} onClick={() => void add()}>{busy && <Loader2 className="size-3.5 animate-spin" />}{busy ? '引入中…' : '引入所选资产'}</button>
      </footer>
    </LibraryDialog>
  )
}
