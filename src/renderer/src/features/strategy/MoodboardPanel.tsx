import React, { useRef, useState } from 'react'
import {
  Bookmark,
  Check,
  ExternalLink,
  FileText,
  ImagePlus,
  Loader2,
  Maximize2,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2
} from 'lucide-react'
import type {
  Project,
  ReferenceCategory,
  ReferenceItem,
  WebReferenceCandidate
} from '@shared/types'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { openAssetFile } from '../library/assetActions'
import { AssetLightbox } from '../library/AssetLightbox'
import { notifyError } from '../library/capture'
import { CATEGORY_LABELS } from '../library/constants'
import { LibraryPickerModal } from '../library/LibraryPickerModal'
import { isReferenceImageSource, originKey, referenceImageSources } from '../library/libraryModel'

interface MoodboardPanelProps {
  project: Project
}

type ToolDrawer = 'search' | 'concept' | 'manual' | null

const CATEGORY_META: Record<ReferenceCategory | 'all', string> = {
  all: '全部',
  spatial: CATEGORY_LABELS.spatial,
  facade: CATEGORY_LABELS.facade,
  interaction: CATEGORY_LABELS.interaction,
  lighting: CATEGORY_LABELS.lighting,
  graphic: CATEGORY_LABELS.graphic
}

export const MoodboardPanel: React.FC<MoodboardPanelProps> = ({ project }) => {
  const {
    updateProject,
    replaceProjectState,
    runAgentTask,
    isAgentRunning,
    libraryItems,
    openLibrary,
    promoteReferenceToLibrary,
    notify
  } = useWorkspaceStore()

  const [filter, setFilter] = useState<ReferenceCategory | 'all'>('all')
  const [toolDrawer, setToolDrawer] = useState<ToolDrawer>(null)
  const [selectedRefId, setSelectedRefId] = useState<string | null>(null)
  const [lightboxId, setLightboxId] = useState<string>()
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({})
  const [pickerProjectId, setPickerProjectId] = useState<string>()
  const [promotingKeys, setPromotingKeys] = useState<string[]>([])
  const promotions = useRef(new Set<string>())

  // Web search drawer state
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<WebReferenceCandidate[]>([])
  const [cachingId, setCachingId] = useState<string | null>(null)
  const [searchCategory, setSearchCategory] = useState<ReferenceCategory>('spatial')

  // AI concept gen state
  const primaryDir = project.strategies.find((s) => s.isPrimary) || project.strategies[0]
  const zones = primaryDir?.spatialZones || []
  const [conceptZone, setConceptZone] = useState(zones[0]?.name || '')
  const [conceptPrompt, setConceptPrompt] = useState('')

  // Manual add state
  const [savingManual, setSavingManual] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newSource, setNewSource] = useState('小红书 / 网络参考')
  const [newSourceUrl, setNewSourceUrl] = useState('')
  const [newImageUrl, setNewImageUrl] = useState('')
  const [newCategory, setNewCategory] = useState<ReferenceCategory>('spatial')
  const [newHighlight, setNewHighlight] = useState('')

  const filtered = project.references.filter((r) => filter === 'all' || r.category === filter)
  const selectedRef = project.references.find((r) => r.id === selectedRefId) || null
  const assetsById = new Map(libraryItems.map((item) => [item.id, item]))
  const lightboxImages = filtered.flatMap((item) => {
    const sources = referenceImageSources(item)
    return sources.length ? [{ key: item.id, title: item.title, sources }] : []
  })

  const promote = async (referenceId: string): Promise<void> => {
    const key = originKey(project.id, referenceId)
    if (promotions.current.has(key)) return
    promotions.current.add(key)
    setPromotingKeys([...promotions.current])
    try {
      await promoteReferenceToLibrary({ projectId: project.id, referenceId })
      notify('已沉淀到个人资产库', 'success')
    } catch (error) {
      notifyError(error, '无法沉淀项目参考')
    } finally {
      promotions.current.delete(key)
      setPromotingKeys([...promotions.current])
    }
  }

  const handleWebSearch = async (overrideQuery?: string): Promise<void> => {
    const q = (overrideQuery ?? searchQuery).trim()
    if (!q) return
    if (overrideQuery) setSearchQuery(overrideQuery)
    setSearching(true)
    try {
      const results = await window.aeStudio.searchWebReferences(q)
      setSearchResults(results)
      if (results.length === 0) notify('未检索到匹配参考图', 'info')
    } catch {
      notify('网络检索暂时不可用', 'error')
    } finally {
      setSearching(false)
    }
  }

  const handleSaveCandidate = async (candidate: WebReferenceCandidate): Promise<void> => {
    setCachingId(candidate.id)
    try {
      const { project: updated } = await window.aeStudio.cacheReferenceToProject({
        projectId: project.id,
        candidate,
        category: searchCategory,
        linkedZone: conceptZone || zones[0]?.name || ''
      })
      replaceProjectState(updated)
      notify('已收入灵感板', 'success')
    } catch {
      notify('缓存失败', 'error')
    } finally {
      setCachingId(null)
    }
  }

  const handleGenerateConcept = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (isAgentRunning) return
    const prompt =
      conceptPrompt.trim() ||
      `${conceptZone || project.name}，${primaryDir?.visualDirection || '高质感线下空间氛围参考'}`
    await runAgentTask({
      projectId: project.id,
      capability: 'visual_generate',
      instruction: prompt,
      linkedZone: conceptZone
    })
    setConceptPrompt('')
    setToolDrawer(null)
  }

  const toggleStar = (refId: string): void => {
    void updateProject({
      ...project,
      references: project.references.map((r) =>
        r.id === refId ? { ...r, isStarred: !r.isStarred } : r
      )
    }).catch((error) => notifyError(error, '无法保存状态'))
  }

  const updateRefZone = (refId: string, linkedZone: string): void => {
    void updateProject({
      ...project,
      references: project.references.map((r) => (r.id === refId ? { ...r, linkedZone } : r))
    }).catch((error) => notifyError(error, '无法关联分区'))
  }

  const bindRefToSlide = (refId: string, slideId: string): void => {
    if (!slideId) return
    const nextSlides = project.deckSlides.map((s) => {
      if (s.id !== slideId) return s
      const exists = s.referenceIds.includes(refId)
      return { ...s, referenceIds: exists ? s.referenceIds : [refId, ...s.referenceIds] }
    })
    void updateProject({ ...project, deckSlides: nextSlides }).then(
      () => notify('已绑定至 PPT 页面', 'success'),
      (error) => notifyError(error, '无法关联 PPT 页')
    )
  }

  const removeRef = (refId: string): void => {
    const current = useWorkspaceStore.getState().projects.find(({ id }) => id === project.id)
    if (!current) return
    if (selectedRefId === refId) setSelectedRefId(null)
    void updateProject({
      ...current,
      references: current.references.filter((r) => r.id !== refId),
      deckSlides: current.deckSlides.map((slide) =>
        slide.referenceIds.includes(refId)
          ? { ...slide, referenceIds: slide.referenceIds.filter((id) => id !== refId) }
          : slide
      )
    }).catch((error) => notifyError(error, '无法移出参考'))
  }

  const handleAddReference = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!newTitle.trim() || savingManual) return
    const imageUrl = newImageUrl.trim()
    const item: ReferenceItem = {
      id: `ref-${crypto.randomUUID()}`,
      type: 'case_study',
      title: newTitle.trim(),
      sourceName: newSource.trim() || '网络收集',
      sourceUrl: newSourceUrl.trim(),
      imageUrl: '',
      localAssetUrl: '',
      localImagePath: '',
      category: newCategory,
      highlights: newHighlight.trim()
        ? newHighlight
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
        : [],
      tags: [CATEGORY_META[newCategory]],
      linkedZone: '',
      isStarred: false
    }
    setSavingManual(true)
    try {
      if (imageUrl) {
        const { project: updated } = await window.aeStudio.cacheReferenceToProject({
          projectId: project.id,
          candidate: { ...item, imageUrl, thumbnailUrl: '' },
          category: item.category,
          highlights: item.highlights
        })
        replaceProjectState(updated)
      } else {
        await updateProject({ ...project, references: [item, ...project.references] })
      }
      setNewTitle('')
      setNewSourceUrl('')
      setNewImageUrl('')
      setNewHighlight('')
      setToolDrawer(null)
      notify('已加入灵感板', 'success')
    } catch (error) {
      notifyError(error, '保存失败')
    } finally {
      setSavingManual(false)
    }
  }

  const suggestedQueries = [
    primaryDir?.toneKeywords.slice(0, 2).join(' ') || '极简木格栅 快闪空间',
    '商业中庭 快闪门头 灯光',
    '展位 特装 极简灯光'
  ]

  const selectedLinkedAsset = selectedRef?.libraryItemId
    ? assetsById.get(selectedRef.libraryItemId)
    : undefined

  return (
    <div className="@container h-full overflow-y-auto px-6 py-5 space-y-5 selectable bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Filter Strip + Subtle Secondary Tools (Zero Duplicate Solid Green CTA) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          size="xs"
          ariaLabel="参考分类筛选"
          value={filter}
          onChange={setFilter}
          options={(Object.keys(CATEGORY_META) as Array<ReferenceCategory | 'all'>).map((cat) => ({
            value: cat,
            label: CATEGORY_META[cat],
            count:
              cat === 'all'
                ? project.references.length
                : project.references.filter((r) => r.category === cat).length
          }))}
        />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPickerProjectId(project.id)}
            className="ae-press ae-btn-secondary h-7 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/50 text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
          >
            <Bookmark className="w-3.5 h-3.5" />
            资产库引入
          </button>
          <button
            type="button"
            onClick={() => setToolDrawer('search')}
            className="ae-press ae-btn-secondary h-7 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/50 text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
          >
            <Search className="w-3.5 h-3.5" />
            联网搜图
          </button>
          <button
            type="button"
            onClick={() => setToolDrawer('concept')}
            className="ae-press h-7 px-2.5 rounded-md text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            生成氛围图
          </button>
          <button
            type="button"
            onClick={() => setToolDrawer('manual')}
            className="ae-press h-7 px-2.5 rounded-md text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            手动
          </button>
        </div>
      </div>

      {/* Restrained Reference Gallery Grid (Optical Zoom + Floating Frosted Controls) */}
      {filtered.length === 0 ? (
        <div className="py-24 text-center text-zinc-500 dark:text-zinc-400 space-y-2">
          <ImagePlus className="w-6 h-6 mx-auto opacity-35" />
          <p className="text-[13px]">当前分类暂无参考图</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 @[560px]:grid-cols-2 @[880px]:grid-cols-3 @[1200px]:grid-cols-4">
          {filtered.map((item) => {
            const displaySrc = referenceImageSources(item).find((src) => !failedSrcs[src])
            return (
              <article
                key={item.id}
                onClick={() => setSelectedRefId(item.id)}
                className="group cursor-pointer rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/55 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-[1.5px]"
              >
                {displaySrc ? (
                  <div className="h-44 relative bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                    <img
                      src={displaySrc}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedSrcs((prev) =>
                          prev[displaySrc] ? prev : { ...prev, [displaySrc]: true }
                        )
                      }
                      className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                    />
                    <div className="absolute top-2 right-2 flex items-center gap-1 translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setLightboxId(item.id)
                        }}
                        className="ae-press p-1.5 rounded-md bg-black/55 backdrop-blur-sm text-white hover:bg-black/75"
                        aria-label="查看大图"
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleStar(item.id)
                        }}
                        className="ae-press p-1.5 rounded-md bg-black/55 backdrop-blur-sm text-white hover:bg-black/75"
                        aria-label="精选"
                      >
                        <Star
                          className={`w-3 h-3 transition-transform ${
                            item.isStarred ? 'fill-amber-300 text-amber-300 ae-check-pop' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="h-32 p-4 bg-zinc-100/80 dark:bg-[#1E2025] flex flex-col justify-between">
                    <span className="text-[10.5px] text-zinc-500 dark:text-zinc-400">
                      {CATEGORY_META[item.category]}
                    </span>
                    <div className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100 line-clamp-2">
                      {item.title}
                    </div>
                  </div>
                )}

                {/* Strictly 2–3 Core Fields */}
                <div className="p-3 space-y-1">
                  <h4 className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {item.title}
                  </h4>
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    <span className="truncate">
                      {item.linkedZone || CATEGORY_META[item.category]}
                    </span>
                    <span className="truncate shrink-0 max-w-[100px]">{item.sourceName}</span>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Detail & Binding Drawer (Progressive Disclosure) */}
      <SlideOverDrawer
        open={Boolean(selectedRef)}
        title={selectedRef?.title || '参考详情'}
        subtitle={selectedRef ? `${CATEGORY_META[selectedRef.category]} · ${selectedRef.sourceName}` : undefined}
        widthClass="w-[440px]"
        onClose={() => setSelectedRefId(null)}
        headerActions={
          selectedRef && (
            <>
              <button
                type="button"
                onClick={() => toggleStar(selectedRef.id)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                title="精选"
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    selectedRef.isStarred ? 'fill-amber-400 text-amber-500' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => removeRef(selectedRef.id)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                title="移出灵感板"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )
        }
      >
        {selectedRef && (
          <div className="space-y-5 text-[12.5px]">
            {(() => {
              const drawerImgSrc = referenceImageSources(selectedRef).find(
                (src) => !failedSrcs[src]
              )
              if (!drawerImgSrc) return null
              return (
                <div className="rounded-lg overflow-hidden border border-black/[0.08] dark:border-white/[0.09] bg-zinc-100 dark:bg-zinc-900">
                  <img
                    src={drawerImgSrc}
                    alt={selectedRef.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedSrcs((prev) =>
                        prev[drawerImgSrc] ? prev : { ...prev, [drawerImgSrc]: true }
                      )
                    }
                    onClick={() => setLightboxId(selectedRef.id)}
                    className="w-full max-h-56 object-cover cursor-zoom-in"
                  />
                </div>
              )
            })()}

            {selectedRef.highlights.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">借鉴要点</div>
                <ul className="space-y-1.5 pl-4 list-disc text-zinc-700 dark:text-zinc-200 leading-relaxed">
                  {selectedRef.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-3 pt-3 border-t border-black/[0.07] dark:border-white/[0.08]">
              <label className="block space-y-1">
                <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">关联空间分区</span>
                <select
                  value={selectedRef.linkedZone}
                  onChange={(e) => updateRefZone(selectedRef.id, e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
                >
                  <option value="">未关联</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.name}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">绑定至 PPT 页面</span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      bindRefToSlide(selectedRef.id, e.target.value)
                      e.target.value = ''
                    }
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
                >
                  <option value="">选择页面…</option>
                  {project.deckSlides.map((s, idx) => (
                    <option key={s.id} value={s.id}>
                      P{idx + 1} · {s.slideType}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="pt-3 border-t border-black/[0.07] dark:border-white/[0.08] flex flex-wrap items-center gap-2">
              {selectedLinkedAsset ? (
                <button
                  type="button"
                  onClick={() =>
                    openLibrary({ assetId: selectedLinkedAsset.id, scope: 'library' })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 text-[#225d4e]" />
                  在资产库查看
                </button>
              ) : (
                <button
                  type="button"
                  disabled={promotingKeys.includes(originKey(project.id, selectedRef.id))}
                  onClick={() => void promote(selectedRef.id)}
                  className="px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] hover:border-[#225d4e]/60 text-[12px] inline-flex items-center gap-1.5"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  沉淀到资产库
                </button>
              )}

              {selectedRef.sourceUrl && (
                <button
                  type="button"
                  onClick={() => void window.aeStudio.openExternal(selectedRef.sourceUrl)}
                  className="px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  来源链接
                </button>
              )}

              {selectedRef.libraryKind === 'document' && selectedLinkedAsset?.attachment && (
                <button
                  type="button"
                  onClick={() => void openAssetFile(selectedLinkedAsset)}
                  className="px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  打开文档
                </button>
              )}
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Tool Drawer: Web Search / AI Concept / Manual Add */}
      <SlideOverDrawer
        open={toolDrawer !== null}
        title={
          toolDrawer === 'search'
            ? '联网搜参考图'
            : toolDrawer === 'concept'
              ? 'AI 生成概念氛围图'
              : '手动收录参考'
        }
        widthClass="w-[480px]"
        onClose={() => setToolDrawer(null)}
      >
        {toolDrawer === 'search' && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleWebSearch()
                }}
                placeholder="空间/材质关键词，如：木格栅 快闪…"
                className="flex-1 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
              />
              <button
                type="button"
                disabled={searching || !searchQuery.trim()}
                onClick={() => void handleWebSearch()}
                className="ae-btn-primary px-3 py-1.5 rounded-lg disabled:opacity-45 text-[12px] font-medium inline-flex items-center gap-1"
              >
                {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '搜索'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              <select
                value={searchCategory}
                onChange={(e) => setSearchCategory(e.target.value as ReferenceCategory)}
                className="px-2 py-1 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-zinc-50 dark:bg-[#141518] outline-none"
              >
                <option value="spatial">空间造型</option>
                <option value="facade">门头坪效</option>
                <option value="interaction">互动机制</option>
                <option value="lighting">灯光材质</option>
                <option value="graphic">平面延展</option>
              </select>
              {suggestedQueries.map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => void handleWebSearch(sq)}
                  className="px-2 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50"
                >
                  {sq}
                </button>
              ))}
            </div>

            {searchResults.length > 0 && (
              <div className="grid grid-cols-2 gap-3 pt-2">
                {searchResults.map((cand) => {
                  const thumbnail = cand.thumbnailUrl || cand.imageUrl
                  const alreadyAdded = project.references.some(
                    (r) =>
                      (thumbnail && r.imageUrl === thumbnail) ||
                      (Boolean(cand.sourceUrl) &&
                        r.sourceUrl === cand.sourceUrl &&
                        r.title === cand.title)
                  )
                  return (
                    <div
                      key={cand.id}
                      className="rounded-lg border border-black/[0.08] dark:border-white/[0.1] overflow-hidden flex flex-col"
                    >
                      <div className="h-28 bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                        {isReferenceImageSource(thumbnail) && (
                          <img
                            src={thumbnail}
                            alt={cand.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-2 flex-1 flex flex-col justify-between gap-2">
                        <div className="text-[11.5px] line-clamp-2">{cand.title}</div>
                        <button
                          type="button"
                          disabled={alreadyAdded || cachingId === cand.id}
                          onClick={() => void handleSaveCandidate(cand)}
                          className="w-full py-1 rounded border border-black/[0.1] dark:border-white/[0.12] hover:border-[#225d4e] text-[11px] inline-flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          {cachingId === cand.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : alreadyAdded ? (
                            '已收入'
                          ) : (
                            '+ 收入'
                          )}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {toolDrawer === 'concept' && (
          <form onSubmit={handleGenerateConcept} className="space-y-4 text-[12.5px]">
            <label className="block space-y-1">
              <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">目标空间分区</span>
              <select
                value={conceptZone}
                onChange={(e) => setConceptZone(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              >
                <option value="">全场主视觉氛围</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.name}>
                    {z.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">画面氛围描述</span>
              <textarea
                rows={4}
                value={conceptPrompt}
                onChange={(e) => setConceptPrompt(e.target.value)}
                placeholder="浅胡桃木格栅与半透宣纸屏风、2700K 暖光、微水泥地台…"
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
              />
            </label>
            <button
              type="submit"
              disabled={isAgentRunning}
              className="ae-btn-primary w-full py-2 rounded-lg disabled:opacity-45 text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAgentRunning ? '生成中…' : '开始生成'}</span>
            </button>
          </form>
        )}

        {toolDrawer === 'manual' && (
          <form onSubmit={handleAddReference} className="space-y-3.5 text-[12.5px]">
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="标题 *"
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                placeholder="来源"
                className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as ReferenceCategory)}
                className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              >
                <option value="spatial">空间造型</option>
                <option value="facade">门头坪效</option>
                <option value="interaction">互动机制</option>
                <option value="lighting">灯光材质</option>
                <option value="graphic">平面延展</option>
              </select>
            </div>
            <input
              value={newImageUrl}
              onChange={(e) => setNewImageUrl(e.target.value)}
              placeholder="图片 URL（可选）"
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
            />
            <input
              value={newSourceUrl}
              onChange={(e) => setNewSourceUrl(e.target.value)}
              placeholder="来源网页 URL（可选）"
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
            />
            <textarea
              rows={3}
              value={newHighlight}
              onChange={(e) => setNewHighlight(e.target.value)}
              placeholder="借鉴要点（每行一条）"
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
            />
            <button
              type="submit"
              disabled={savingManual}
              className="ae-btn-primary w-full py-2 rounded-lg text-[12.5px] font-medium disabled:opacity-45"
            >
              {savingManual ? '保存中…' : '加入灵感板'}
            </button>
          </form>
        )}
      </SlideOverDrawer>

      {pickerProjectId === project.id && (
        <LibraryPickerModal project={project} onClose={() => setPickerProjectId(undefined)} />
      )}
      {lightboxId && lightboxImages.some(({ key }) => key === lightboxId) && (
        <AssetLightbox
          images={lightboxImages}
          activeKey={lightboxId}
          onChange={setLightboxId}
          onClose={() => setLightboxId(undefined)}
        />
      )}
    </div>
  )
}
