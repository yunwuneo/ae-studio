import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import { Plus, Search, SlidersHorizontal, Star, Upload, X } from 'lucide-react'
import type { LibraryImportDefaults, LibraryItem } from '@shared/types'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { usePresence } from '../../components/ui/usePresence'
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
  return (
    commandPaletteOpen ||
    newProjectModalOpen ||
    Boolean(
      document.querySelector(
        '[data-library-overlay], [data-modal-overlay], [data-model-switcher], [data-overflow-menu]'
      )
    )
  )
}

export function LibraryView() {
  const {
    clients, projects, libraryItems, libraryNavContext, platform, consumeLibraryNavContext,
    promoteReferenceToLibrary, importLibraryFilePaths, importLibraryClipboardImage, notify
  } = useWorkspaceStore()
  const [filters, setFilters] = useState<LibraryFilters>(DEFAULT_FILTERS)
  const [query, setQuery] = useState('')
  const [starredOnly, setStarredOnly] = useState(false)
  const [starPopKey, setStarPopKey] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selectedKey, setSelectedKey] = useState<string>()
  const [lastSelectedEntry, setLastSelectedEntry] = useState<LibraryEntry>()
  const [moveDirection, setMoveDirection] = useState<1 | -1>(1)
  const [recentCreatedKey, setRecentCreatedKey] = useState<string>()
  const recentTimerRef = useRef<number | undefined>(undefined)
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
  const pasteShortcut = shortcut(platform, 'V')
  const entries = useMemo(() => libraryEntries(libraryItems, projects), [libraryItems, projects])
  const pendingCount = entries.length - libraryItems.length
  const selected = entries.find(({ key }) => key === selectedKey)
  const scrimPresence = usePresence(Boolean(selected && !inline), 200)

  useEffect(() => {
    if (selected) setLastSelectedEntry(selected)
  }, [selected])

  useEffect(() => () => {
    window.clearTimeout(recentTimerRef.current)
  }, [])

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

  function select(key?: string, addToProject = false, dir: 1 | -1 = 1): void {
    setMoveDirection(dir)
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
    setRecentCreatedKey(item.id)
    window.clearTimeout(recentTimerRef.current)
    recentTimerRef.current = window.setTimeout(() => setRecentCreatedKey(undefined), 950)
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
    select(key, false, amount >= 0 ? 1 : -1)
    if (focusCard) root.current?.querySelector<HTMLElement>(`[data-library-card="${CSS.escape(key)}"]`)?.focus({ preventScroll: true })
  }

  const onKeyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {})
  onKeyHandlerRef.current = (event: KeyboardEvent) => {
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

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyHandlerRef.current(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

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

  const onPasteHandlerRef = useRef<(event: ClipboardEvent) => void>(() => {})
  onPasteHandlerRef.current = (event: ClipboardEvent) => {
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

  useEffect(() => {
    const listener = (event: ClipboardEvent) => onPasteHandlerRef.current(event)
    window.addEventListener('paste', listener)
    return () => window.removeEventListener('paste', listener)
  }, [])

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
  const inspectorEntry = inline ? selected : selected ?? lastSelectedEntry

  return (
    <div
      ref={root}
      className="relative flex h-full overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]"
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
        <header className={`sticky top-0 z-10 border-b bg-white/85 backdrop-blur-md dark:bg-[#141518]/95 ${DIVIDER}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2">
            {/* Left: Spring-gliding Scope SegmentedControl */}
            <div className="flex items-center gap-2 min-w-0">
              <SegmentedControl
                size="sm"
                semantics="radio"
                ariaLabel="来源范围"
                value={filters.scope}
                onChange={(scope) => setFilters((c) => ({ ...c, scope }))}
                options={[
                  { value: 'all', label: '全部', count: entries.length },
                  { value: 'library', label: '个人库', count: libraryItems.length },
                  { value: 'pending', label: '待沉淀', count: pendingCount }
                ]}
              />
            </div>

            {/* Right: Expanding Search + Star + Collapsible Filter Trigger + Single Primary CTA */}
            <div className="flex max-w-full flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-500 dark:text-zinc-400" />
                <input
                  ref={search}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label="搜索资产"
                  placeholder="搜索资产…"
                  className={`${INPUT_BASE} w-44 py-1.5 pr-12 pl-7 text-xs transition-[width] duration-200 ease-out sm:w-52 focus:w-64 sm:focus:w-72`}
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
                  <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {findShortcut}
                  </kbd>
                )}
              </div>

              <button
                type="button"
                aria-pressed={starredOnly}
                className={`${BUTTON_BASE} ${starredOnly ? BUTTON_ACTIVE : BUTTON_IDLE}`}
                onClick={() => {
                  const next = !starredOnly
                  setStarredOnly(next)
                  if (next) setStarPopKey((k) => k + 1)
                }}
              >
                <Star
                  key={starPopKey}
                  className={`size-3.5 ${starredOnly ? `fill-amber-400 text-amber-500 ${starPopKey > 0 ? 'ae-star-pop' : ''}` : ''}`}
                />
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
                  <span className="px-1.5 py-px rounded-full bg-[#225d4e]/12 text-[#225d4e] dark:bg-emerald-500/18 dark:text-emerald-300 text-[10px] font-mono tabular-nums">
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

          <div
            className="ae-collapse"
            data-open={showFilterDrawer ? 'true' : 'false'}
            aria-hidden={!showFilterDrawer}
            inert={!showFilterDrawer}
          >
            <div>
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
            </div>
          </div>
        </header>

        <div className="@container/library-grid p-5">
          {visible.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 @[580px]/library-grid:grid-cols-2 @[890px]/library-grid:grid-cols-3 @[1240px]/library-grid:grid-cols-4">
              {visible.map((entry, index) => {
                const stagger = index < 16
                return (
                  <AssetCard
                    key={entry.key}
                    entry={entry}
                    selected={entry.key === selectedKey}
                    highlighted={entry.key === recentCreatedKey}
                    promoting={promoting.includes(entry.key)}
                    clients={clients}
                    projects={projects}
                    onSelect={() => select(entry.key)}
                    onImage={() => setLightbox(entry.key)}
                    onAddToProject={() => select(entry.key, true)}
                    onPromote={() => void promote(entry)}
                    onStar={() => void saveAssetFields(entry.item.id, { isStarred: !entry.item.isStarred }).catch((error) => notifyError(error, '无法修改精选状态'))}
                    className={stagger ? 'ae-enter' : ''}
                    style={stagger ? ({ '--i': Math.min(index, 15) } as CSSProperties) : undefined}
                  />
                )
              })}
            </div>
          ) : (
            <EmptyLibrary
              mode={starredOnly ? 'starred' : !entries.length ? 'empty' :
                filters.scope === 'library' && !libraryItems.length && !!pendingCount ? 'pending' : 'filtered'}
              pasteShortcut={pasteShortcut}
              onCapture={captureAsset} onPending={() => reset({ scope: 'pending' })}
              onReset={() => reset()} onClearStar={() => setStarredOnly(false)}
            />
          )}
        </div>
      </div>

      {!inline && scrimPresence.mounted && (
        <button
          type="button"
          className={`absolute inset-0 z-[15] bg-black/25 transition-opacity duration-200 ease-out ${
            scrimPresence.visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          aria-label="关闭资产详情"
          onClick={() => select()}
        />
      )}
      {inspectorEntry && (inline ? Boolean(selected) : true) && (
        <AssetInspector
          entry={inspectorEntry}
          inline={inline}
          open={Boolean(selected)}
          direction={moveDirection}
          promoteBusy={promoting.includes(inspectorEntry.key)}
          projectMenuRequest={projectMenuRequest}
          canMove={visible.length > 1 || (visible.length > 0 && !visible.some(({ key }) => selectedKey === key))}
          onPromote={() => void promote(inspectorEntry)}
          onClose={() => select()}
          onMove={move}
          onViewImage={() => setLightbox(inspectorEntry.key)}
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

function EmptyLibraryFrames() {
  return (
    <svg
      width="124"
      height="64"
      viewBox="0 0 124 64"
      fill="none"
      aria-hidden="true"
      className="mb-2 text-zinc-400/70 dark:text-zinc-500/70"
    >
      <rect
        x="8"
        y="14"
        width="34"
        height="40"
        rx="4"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="3 3"
        transform="rotate(-6 8 14)"
      />
      <rect
        x="80"
        y="11"
        width="34"
        height="40"
        rx="4"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="3 3"
        transform="rotate(6 80 11)"
      />
      <rect
        x="42"
        y="6"
        width="40"
        height="48"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeDasharray="3.5 3"
      />
      <circle cx="54" cy="21" r="3" stroke="currentColor" strokeWidth="1" opacity="0.7" />
      <path
        d="M47 42L56 32L63 39L68 34L77 44"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.7"
      />
    </svg>
  )
}

function EmptyLibrary({ mode, pasteShortcut, onCapture, onPending, onReset, onClearStar }: {
  mode: 'empty' | 'starred' | 'pending' | 'filtered'
  pasteShortcut: string
  onCapture: (tab: CaptureTab) => void
  onPending: () => void
  onReset: () => void
  onClearStar: () => void
}) {
  const content = {
    empty: ['收录第一条资产', '从网页、本地文件、剪贴板或一条文字灵感开始。'],
    starred: ['没有符合条件的精选资产', '用星标将值得反复参考的资产加入精选。'],
    pending: ['个人库暂时为空', '已有项目参考可以沉淀到个人库。'],
    filtered: ['没有符合条件的资产', '调整搜索词或重置筛选。']
  }[mode]
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-2 px-4 py-16 text-center">
      <EmptyLibraryFrames />
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{content[0]}</h2>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">{content[1]}</p>
      <p className="mt-0.5 text-[11.5px] font-mono text-zinc-500 dark:text-zinc-400">
        {pasteShortcut} 直接粘贴截图或链接 · 拖入文件即归档
      </p>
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
