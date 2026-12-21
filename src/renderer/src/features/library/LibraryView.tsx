import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Archive, Bookmark, Plus, Search, SlidersHorizontal, Star, Upload, X } from 'lucide-react'
import type { LibraryImportDefaults, LibraryItem } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { AddAssetModal, CAPTURE_TABS, type AddAssetOptions, type CaptureTab } from './AddAssetModal'
import { AssetCard } from './AssetCard'
import { AssetInspector } from './AssetInspector'
import { AssetLightbox } from './AssetLightbox'
import { clipboardFilePaths, fileEntries, imageBytes, isLocalPasteTarget, isTyping, notifyError, notifyImport, pastedImage } from './capture'
import { BUTTON, BUTTON_ACTIVE, BUTTON_BASE, BUTTON_IDLE, DIVIDER, ICON_BUTTON_BASE, ICON_BUTTON_IDLE, INPUT_BASE, PRIMARY, shortcut } from './constants'
import { DEFAULT_FILTERS, LibraryFilterBar, type LibraryFilters } from './LibraryFilterBar'
import { assetCovers, httpUrl, libraryEntries, matchesAsset, type LibraryEntry } from './libraryModel'
import { saveAssetFields } from './useAssetAutosave'

function overlayOpen(): boolean {
  const { commandPaletteOpen, newProjectModalOpen } = useWorkspaceStore.getState()
  return commandPaletteOpen || newProjectModalOpen || Boolean(document.querySelector('[data-library-overlay]'))
}

export function LibraryView() {
  const {
    clients, projects, libraryItems, libraryNavContext, platform, consumeLibraryNavContext,
    promoteReferenceToLibrary, importLibraryFilePaths, importLibraryClipboardImage, notify
  } = useWorkspaceStore()
  const [filters, setFilters] = useState<LibraryFilters>(DEFAULT_FILTERS)
  const [query, setQuery] = useState('')
  const [starredOnly, setStarredOnly] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selectedKey, setSelectedKey] = useState<string>()
  const selectionRef = useRef<string | undefined>(undefined)
  const [projectMenuRequest, setProjectMenuRequest] = useState(0)
  const [capture, setCapture] = useState<AddAssetOptions>()
  const [lightbox, setLightbox] = useState<string>()
  const [inline, setInline] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [promoting, setPromoting] = useState<string[]>([])
  const promotingRef = useRef(new Set<string>())
  const root = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const dragCounterRef = useRef(0)
  const findShortcut = shortcut(platform, 'F')
  const entries = useMemo(() => libraryEntries(libraryItems, projects), [libraryItems, projects])
  const pendingCount = entries.length - libraryItems.length
  const selected = entries.find(({ key }) => key === selectedKey)

  const visible = useMemo(() => entries.filter(({ item, pending }) => {
    if (filters.scope === 'library' && pending || filters.scope === 'pending' && !pending) return false
    return (!starredOnly || item.isStarred) &&
      (filters.kind === 'all' || filters.kind === item.kind) &&
      (filters.category === 'all' || filters.category === item.category) &&
      (!filters.clientId || item.linkedClientIds.includes(filters.clientId)) &&
      (!filters.projectId || item.linkedProjectIds.includes(filters.projectId)) &&
      matchesAsset(item, query)
  }).sort((a, b) => {
    if (filters.sort === 'thoughts') {
      const difference = b.item.thoughtLog.length - a.item.thoughtLog.length
      if (difference) return difference
    }
    const field = filters.sort === 'created' ? 'createdAt' : 'updatedAt'
    return b.item[field].localeCompare(a.item[field])
  }), [entries, filters, query, starredOnly])

  const images = useMemo(() => {
    const candidates = [...visible]
    const current = entries.find(({ key }) => key === lightbox)
    if (current && !candidates.some(({ key }) => key === current.key)) candidates.unshift(current)
    return candidates.flatMap(({ key, item }) => {
      const sources = assetCovers(item)
      return item.kind !== 'document' && sources.length ? [{ key, title: item.title, sources }] : []
    })
  }, [entries, visible, lightbox])

  const activeAdvancedFilterCount =
    Number(filters.kind !== 'all') +
    Number(filters.category !== 'all') +
    Number(Boolean(filters.clientId)) +
    Number(Boolean(filters.projectId)) +
    Number(filters.sort !== 'updated')

  const canReset = Boolean(
    query || starredOnly || filters.scope !== 'all' || activeAdvancedFilterCount > 0
  )

  function reset(next: Partial<LibraryFilters> = {}): void {
    setFilters({ ...DEFAULT_FILTERS, ...next })
    setQuery('')
    setStarredOnly(false)
  }

  function select(key?: string, addToProject = false): void {
    selectionRef.current = key
    setSelectedKey(key)
    setProjectMenuRequest((current) => addToProject ? current + 1 : 0)
    if (key && window.innerWidth < 1480 && useWorkspaceStore.getState().agentDrawerOpen) {
      useWorkspaceStore.getState().setAgentDrawerOpen(false)
    }
  }

  function captureAsset(defaultTab: CaptureTab = 'url', initialUrl?: string): void {
    setCapture({
      defaultTab, initialUrl,
      presetClientIds: filters.clientId ? [filters.clientId] : [],
      presetProjectIds: filters.projectId ? [filters.projectId] : []
    })
  }

  function revealCreated(item: LibraryItem): void {
    if (filters.scope === 'pending' || filters.kind !== 'all' && filters.kind !== item.kind ||
      filters.category !== 'all' && filters.category !== item.category ||
      filters.clientId && !item.linkedClientIds.includes(filters.clientId) ||
      filters.projectId && !item.linkedProjectIds.includes(filters.projectId) ||
      starredOnly && !item.isStarred || !matchesAsset(item, query)
    ) reset()
    select(item.id)
  }

  useEffect(() => {
    const element = root.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setInline(entry.contentRect.width >= 1024))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!libraryNavContext) return
    const context = consumeLibraryNavContext()
    if (!context) return
    reset({ scope: context.scope ?? 'all', clientId: context.clientId ?? '', projectId: context.projectId ?? '' })
    if (context.clientId || context.projectId) setFiltersOpen(true)
    const item = context.assetId && useWorkspaceStore.getState().libraryItems.find(({ id }) => id === context.assetId)
    select(item ? item.id : undefined)
    if (context.assetId && !item) notify('该资产已不在个人库中', 'info')
  }, [libraryNavContext, consumeLibraryNavContext, notify])

  useEffect(() => {
    if (!selectedKey) return
    root.current?.querySelector(`[data-library-card="${CSS.escape(selectedKey)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selectedKey])

  const move = (amount: number, focusCard = false): void => {
    if (!visible.length) return
    const current = visible.findIndex(({ key }) => key === selectedKey)
    const index = current === -1 ? amount < 0 ? visible.length - 1 : 0 : Math.max(0, Math.min(current + amount, visible.length - 1))
    const key = visible[index].key
    select(key)
    if (focusCard) root.current?.querySelector<HTMLElement>(`[data-library-card="${CSS.escape(key)}"]`)?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || overlayOpen() || document.querySelector('[data-library-popover]')) return

      if (event.key === 'Escape') {
        if (selected) {
          event.preventDefault()
          const inlineCancel = root.current?.querySelector<HTMLButtonElement>('[data-library-inline-cancel]')
          if (inlineCancel) inlineCancel.click()
          else select()
        } else if (query) {
          event.preventDefault()
          setQuery('')
        }
        return
      }

      const key = event.key.toLowerCase()
      const modified = event.metaKey || event.ctrlKey
      if (modified && event.shiftKey && key === 'n') {
        event.preventDefault()
        captureAsset()
      } else if ((modified && key === 'f') || (!modified && !event.altKey && key === '/' && !isTyping(event.target))) {
        event.preventDefault()
        search.current?.focus()
        search.current?.select()
      } else if (!modified && !event.altKey && !isTyping(event.target)) {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault()
          move(event.key === 'ArrowUp' ? -1 : 1, event.target instanceof HTMLElement && event.target.hasAttribute('data-library-card'))
        } else if (event.code === 'Space' && !(event.target instanceof HTMLElement && event.target.closest('button, a, summary'))) {
          const activeKey = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-library-card]')?.dataset.libraryCard : undefined
          const image = images.find(({ key: imageKey }) => imageKey === (activeKey ?? selectedKey))
          if (image) {
            event.preventDefault()
            setLightbox(image.key)
          }
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function importDefaults(): LibraryImportDefaults {
    return {
      ...(filters.clientId ? { linkedClientIds: [filters.clientId] } : {}),
      ...(filters.projectId ? { linkedProjectIds: [filters.projectId] } : {})
    }
  }

  async function importPaths(paths: string[]): Promise<void> {
    try {
      const result = await importLibraryFilePaths(paths, importDefaults())
      notifyImport(result)
      if (result.imported[0]) revealCreated(result.imported[0])
    } catch (error) {
      notifyError(error, '无法归档文件')
    }
  }

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || overlayOpen() || isLocalPasteTarget(event.target) || isLocalPasteTarget(document.activeElement)) return
      const data = event.clipboardData
      if (!data) return
      const paths = clipboardFilePaths(data, platform)
      if (paths.length) {
        event.preventDefault()
        void importPaths(paths)
        return
      }
      const file = pastedImage(data)
      if (file) {
        event.preventDefault()
        void imageBytes(file).then((bytes) => importLibraryClipboardImage({ mode: 'bytes', bytes, defaults: importDefaults() })).then((item) => {
          revealCreated(item)
          notify('剪贴板图片已收录', 'success')
        }).catch((error) => notifyError(error, '无法收录剪贴板图片'))
        return
      }
      const url = httpUrl(data.getData('text/plain'))
      if (url) {
        event.preventDefault()
        captureAsset('url', url)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  async function promote(entry: LibraryEntry): Promise<void> {
    const pending = entry.pending
    if (!pending || promotingRef.current.has(entry.key)) return
    promotingRef.current.add(entry.key)
    setPromoting([...promotingRef.current])
    const originalSelection = selectionRef.current
    try {
      const { item } = await promoteReferenceToLibrary({ projectId: pending.project.id, referenceId: pending.referenceId })
      if (selectionRef.current === originalSelection) select(item.id)
      notify('项目参考已沉淀到个人库', 'success')
    } catch (error) {
      notifyError(error, '无法沉淀项目参考')
    } finally {
      promotingRef.current.delete(entry.key)
      setPromoting([...promotingRef.current])
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    dragCounterRef.current = 0
    setDragging(false)
    if (overlayOpen() || !event.dataTransfer.files.length) return
    const paths = fileEntries(event.dataTransfer.files).map(({ path }) => path)
    if (paths.length) void importPaths(paths)
    else notify('无法读取这些文件的位置', 'error')
  }

  const showFilterDrawer = filtersOpen || activeAdvancedFilterCount > 0

  return (
    <div
      ref={root}
      className="relative flex h-full overflow-hidden bg-[#F7F7F5] dark:bg-[#141518]"
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes('Files') || overlayOpen()) return
        event.preventDefault()
        dragCounterRef.current += 1
        setDragging(true)
      }}
      onDragOverCapture={(event) => {
        if (event.target instanceof Element && event.target.closest('[data-library-cover-drop]')) {
          dragCounterRef.current = 0
          if (dragging) setDragging(false)
        }
      }}
      onDragOver={(event) => { event.preventDefault(); if (event.dataTransfer.types.includes('Files')) event.dataTransfer.dropEffect = 'copy' }}
      onDragLeave={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        dragCounterRef.current = Math.max(0, dragCounterRef.current - 1)
        if (dragCounterRef.current === 0) setDragging(false)
      }}
      onDrop={handleDrop}
    >
      <div className="min-w-0 flex-1 overflow-y-auto">
        {/* Single Sleek Header Bar (eliminates duplicate page title & 3-row filter wall) */}
        <header className={`sticky top-0 z-10 border-b bg-white/90 backdrop-blur-md dark:bg-[#17181C]/95 ${DIVIDER}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5">
            {/* Left: Clean Scope Switcher */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="inline-flex rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.07]" role="group" aria-label="来源范围">
                {(
                  [
                    { key: 'all', label: '全部', count: entries.length },
                    { key: 'library', label: '个人库', count: libraryItems.length },
                    { key: 'pending', label: '待沉淀', count: pendingCount }
                  ] as const
                ).map(({ key, label, count }) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filters.scope === key}
                    onClick={() => setFilters((c) => ({ ...c, scope: key }))}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] whitespace-nowrap transition-all ${
                      filters.scope === key
                        ? 'bg-white font-semibold text-zinc-900 shadow-xs dark:bg-[#262830] dark:text-zinc-100'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="text-[10.5px] font-mono opacity-65">{count}</span>
                  </button>
                ))}
              </div>

              <span className="text-[11.5px] text-zinc-400 hidden xl:inline">
                支持 {shortcut(platform, 'V')} 粘贴截图 / 链接或拖拽归档
              </span>
            </div>

            {/* Right: Search + Star + Collapsible Filter Trigger + Primary CTA */}
            <div className="flex max-w-full flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  ref={search}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label="搜索资产"
                  placeholder="搜索资产…"
                  className={`${INPUT_BASE} w-44 py-1.5 pr-14 pl-7 text-xs sm:w-52`}
                />
                {query ? (
                  <button
                    type="button"
                    className={`${ICON_BUTTON_BASE} ${ICON_BUTTON_IDLE} absolute top-1/2 right-1 -translate-y-1/2 p-0.5`}
                    aria-label="清空搜索"
                    onClick={() => setQuery('')}
                  >
                    <X className="size-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-zinc-400">
                    {findShortcut}
                  </kbd>
                )}
              </div>

              <button
                type="button"
                aria-pressed={starredOnly}
                className={`${BUTTON_BASE} ${starredOnly ? BUTTON_ACTIVE : BUTTON_IDLE}`}
                onClick={() => setStarredOnly(!starredOnly)}
              >
                <Star className={`size-3.5 ${starredOnly ? 'fill-amber-400 text-amber-500' : ''}`} />
                精选
              </button>

              <button
                type="button"
                aria-expanded={showFilterDrawer}
                className={`${BUTTON_BASE} ${showFilterDrawer ? BUTTON_ACTIVE : BUTTON_IDLE}`}
                onClick={() => setFiltersOpen((v) => !v)}
              >
                <SlidersHorizontal className="size-3.5" />
                <span>筛选</span>
                {activeAdvancedFilterCount > 0 && (
                  <span className="px-1.5 py-px rounded-full bg-[#225d4e] text-white text-[10px] font-mono">
                    {activeAdvancedFilterCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                className={PRIMARY}
                title={`新增资产 (${shortcut(platform, platform === 'darwin' ? '⇧N' : 'Shift+N')})`}
                onClick={() => captureAsset()}
              >
                <Plus className="size-4" />
                新增资产
              </button>
            </div>
          </div>

          {showFilterDrawer && (
            <LibraryFilterBar
              value={filters}
              clients={clients}
              projects={projects}
              count={visible.length}
              canReset={canReset}
              onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))}
              onReset={() => {
                reset()
                setFiltersOpen(false)
              }}
            />
          )}
        </header>

        <div className="@container/library-grid p-5">
          {visible.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 @[580px]/library-grid:grid-cols-2 @[890px]/library-grid:grid-cols-3 @[1240px]/library-grid:grid-cols-4">
              {visible.map((entry) => (
                <AssetCard
                  key={entry.key} entry={entry} selected={entry.key === selectedKey} promoting={promoting.includes(entry.key)}
                  clients={clients} projects={projects} onSelect={() => select(entry.key)} onImage={() => setLightbox(entry.key)}
                  onAddToProject={() => select(entry.key, true)} onPromote={() => void promote(entry)}
                  onStar={() => void saveAssetFields(entry.item.id, { isStarred: !entry.item.isStarred }).catch((error) => notifyError(error, '无法修改精选状态'))}
                />
              ))}
            </div>
          ) : (
            <EmptyLibrary
              mode={starredOnly ? 'starred' : !entries.length ? 'empty' :
                filters.scope === 'library' && !libraryItems.length && !!pendingCount ? 'pending' : 'filtered'}
              onCapture={captureAsset} onPending={() => reset({ scope: 'pending' })}
              onReset={() => reset()} onClearStar={() => setStarredOnly(false)}
            />
          )}
        </div>
      </div>

      {selected && !inline && <button type="button" className="absolute inset-0 z-[15] bg-black/25" aria-label="关闭资产详情" onClick={() => select()} />}
      {selected && (
        <AssetInspector
          entry={selected} inline={inline} promoteBusy={promoting.includes(selected.key)}
          projectMenuRequest={projectMenuRequest} canMove={visible.length > 1 || (visible.length > 0 && !visible.some(({ key }) => selectedKey === key))}
          onPromote={() => void promote(selected)} onClose={() => select()} onMove={move} onViewImage={() => setLightbox(selected.key)}
        />
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-[#225d4e]/12 p-4 backdrop-blur-[2px]">
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#225d4e]/60 bg-white/75 text-[#225d4e] dark:border-emerald-400/60 dark:bg-[#1C1D22]/85 dark:text-emerald-300">
            <Upload className="size-8" /><p className="text-sm font-semibold">松开归档到个人资产库</p>
          </div>
        </div>
      )}
      {capture && <AddAssetModal {...capture} onClose={() => setCapture(undefined)} onCreated={(item) => { setCapture(undefined); revealCreated(item) }} />}
      {lightbox && images.some(({ key }) => key === lightbox) &&
        <AssetLightbox images={images} activeKey={lightbox} onChange={setLightbox} onClose={() => setLightbox(undefined)} />}
    </div>
  )
}

function EmptyLibrary({ mode, onCapture, onPending, onReset, onClearStar }: {
  mode: 'empty' | 'starred' | 'pending' | 'filtered'
  onCapture: (tab: CaptureTab) => void
  onPending: () => void
  onReset: () => void
  onClearStar: () => void
}) {
  const Icon = mode === 'starred' ? Star : mode === 'pending' ? Archive : mode === 'filtered' ? Search : Bookmark
  const content = {
    empty: ['收录第一条资产', '从网页、本地文件、剪贴板或一条文字灵感开始。'],
    starred: ['没有符合条件的精选资产', '用星标将值得反复参考的资产加入精选。'],
    pending: ['个人库暂时为空', '已有项目参考可以沉淀到个人库。'],
    filtered: ['没有符合条件的资产', '调整搜索词或重置筛选。']
  }[mode]
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-2 px-4 py-14 text-center">
      <span className="mb-1 grid size-12 place-items-center rounded-xl bg-[#225d4e]/10 dark:bg-emerald-500/15 text-[#225d4e] dark:text-emerald-300"><Icon className="size-5" /></span>
      <h2 className="text-sm font-semibold">{content[0]}</h2>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">{content[1]}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {mode === 'empty' && CAPTURE_TABS.map(({ id, icon: EntryIcon, label }) => (
          <button type="button" className={BUTTON} key={id} onClick={() => onCapture(id)}><EntryIcon className="size-3.5" />{label}</button>
        ))}
        {mode === 'starred' && <button type="button" className={BUTTON} onClick={onClearStar}>关闭精选筛选</button>}
        {mode === 'pending' && <button type="button" className={BUTTON} onClick={onPending}>查看待沉淀</button>}
        {(mode === 'starred' || mode === 'filtered') && <button type="button" className={BUTTON} onClick={onReset}>重置全部筛选</button>}
      </div>
    </div>
  )
}
