import React, { useRef, useState } from 'react'
import {
  Bookmark,
  Check,
  ExternalLink,
  FileText,
  ImagePlus,
  Loader2,
  Maximize2,
  MessageSquareText,
  NotebookPen,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X
} from 'lucide-react'
import type {
  Project,
  ReferenceCategory,
  ReferenceItem,
  WebReferenceCandidate
} from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { openAssetFile } from '../library/assetActions'
import { AssetLightbox } from '../library/AssetLightbox'
import { notifyError } from '../library/capture'
import { BUTTON_ACTIVE, BUTTON_BASE, BUTTON_IDLE, CATEGORY_LABELS, NOTE_COLORS, noteColor } from '../library/constants'
import { LibraryPickerModal } from '../library/LibraryPickerModal'
import { isReferenceImageSource, originKey, referenceImageSources } from '../library/libraryModel'

interface MoodboardPanelProps {
  project: Project
}

const CATEGORY_META: Record<ReferenceCategory | 'all', string> = {
  all: '全部参考',
  spatial: CATEGORY_LABELS.spatial,
  facade: CATEGORY_LABELS.facade,
  interaction: CATEGORY_LABELS.interaction,
  lighting: CATEGORY_LABELS.lighting,
  graphic: CATEGORY_LABELS.graphic
}

export const MoodboardPanel: React.FC<MoodboardPanelProps> = ({ project }) => {
  const { updateProject, replaceProjectState, runAgentTask, isAgentRunning, libraryItems, openLibrary, promoteReferenceToLibrary, notify } =
    useWorkspaceStore()

  const [filter, setFilter] = useState<ReferenceCategory | 'all'>('all')
  const [addingManual, setAddingManual] = useState(false)
  const [savingManual, setSavingManual] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [conceptOpen, setConceptOpen] = useState(false)
  const [lightboxId, setLightboxId] = useState<string>()
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({})
  const [pickerProjectId, setPickerProjectId] = useState<string>()
  const [bindingCardId, setBindingCardId] = useState<string | null>(null)
  const [promotingKeys, setPromotingKeys] = useState<string[]>([])
  const promotions = useRef(new Set<string>())

  // Live Web Reference Search state
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<WebReferenceCandidate[]>([])
  const [cachingId, setCachingId] = useState<string | null>(null)
  const [searchCategory, setSearchCategory] = useState<ReferenceCategory>('spatial')

  // AI Concept Image Gen state
  const primaryDir = project.strategies.find((s) => s.isPrimary) || project.strategies[0]
  const zones = primaryDir?.spatialZones || []
  const [conceptZone, setConceptZone] = useState(zones[0]?.name || '')
  const [conceptPrompt, setConceptPrompt] = useState('')

  // Manual add state
  const [newTitle, setNewTitle] = useState('')
  const [newSource, setNewSource] = useState('小红书 / 网络参考')
  const [newSourceUrl, setNewSourceUrl] = useState('')
  const [newImageUrl, setNewImageUrl] = useState('')
  const [newCategory, setNewCategory] = useState<ReferenceCategory>('spatial')
  const [newHighlight, setNewHighlight] = useState('')

  const filtered = project.references.filter((r) => filter === 'all' || r.category === filter)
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
      notify('项目参考已沉淀到个人库', 'success')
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
    setSearchOpen(true)
    try {
      const results = await window.aeStudio.searchWebReferences(q)
      setSearchResults(results)
      if (results.length === 0) {
        notify('未检索到匹配参考图，可尝试更简洁的空间/材质关键词（如：木格栅 快闪）', 'info')
      }
    } catch {
      notify('网络检索暂时不可用，请检查网络连接', 'error')
    } finally {
      setSearching(false)
    }
  }

  const handleSaveCandidate = async (candidate: WebReferenceCandidate): Promise<void> => {
    setCachingId(candidate.id)
    try {
      const { project: updated, item } = await window.aeStudio.cacheReferenceToProject({
        projectId: project.id,
        candidate,
        category: searchCategory,
        linkedZone: conceptZone || zones[0]?.name || ''
      })
      replaceProjectState(updated)
      notify(item.localAssetUrl ? `已将「${candidate.title.slice(0, 24)}」缓存至本地灵感板`
        : '参考已保存在灵感板，封面未能缓存', item.localAssetUrl ? 'success' : 'info')
    } catch {
      notify('缓存参考图失败，请重试', 'error')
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
    setConceptOpen(false)
  }

  const toggleStar = (refId: string): void => {
    const next = project.references.map((r) =>
      r.id === refId ? { ...r, isStarred: !r.isStarred } : r
    )
    void updateProject({ ...project, references: next }).catch((error) => notifyError(error, '无法保存精选状态'))
  }

  const updateRefZone = (refId: string, linkedZone: string): void => {
    const next = project.references.map((r) => (r.id === refId ? { ...r, linkedZone } : r))
    void updateProject({ ...project, references: next }).catch((error) => notifyError(error, '无法关联空间分区'))
  }

  const bindRefToSlide = (refId: string, slideId: string): void => {
    if (!slideId) return
    const nextSlides = project.deckSlides.map((s) => {
      if (s.id !== slideId) return s
      const exists = s.referenceIds.includes(refId)
      return {
        ...s,
        referenceIds: exists ? s.referenceIds : [refId, ...s.referenceIds]
      }
    })
    const targetSlide = project.deckSlides.find((s) => s.id === slideId)
    void updateProject({ ...project, deckSlides: nextSlides }).then(
      () => notify(`已关联至 PPT「${targetSlide?.title.slice(0, 18) || '选定页'}」`, 'success'),
      (error) => notifyError(error, '无法关联 PPT 页')
    )
  }

  const removeRef = (refId: string): void => {
    const current = useWorkspaceStore.getState().projects.find(({ id }) => id === project.id)
    if (!current) return
    void updateProject({
      ...current,
      references: current.references.filter((r) => r.id !== refId),
      deckSlides: current.deckSlides.map((slide) => slide.referenceIds.includes(refId)
        ? { ...slide, referenceIds: slide.referenceIds.filter((id) => id !== refId) }
        : slide)
    }).catch((error) => notifyError(error, '无法移出项目参考'))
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
        : ['待补充借鉴亮点'],
      tags: [CATEGORY_META[newCategory]],
      linkedZone: '',
      isStarred: true,
      accentGradient: 'from-zinc-800 via-emerald-950 to-slate-900'
    }
    setSavingManual(true)
    try {
      let coverCached = false
      if (imageUrl) {
        const { project: updated, item: cached } = await window.aeStudio.cacheReferenceToProject({
          projectId: project.id,
          candidate: { ...item, imageUrl, thumbnailUrl: '' },
          category: item.category,
          highlights: item.highlights
        })
        replaceProjectState(updated)
        coverCached = Boolean(cached.localAssetUrl)
      } else {
        await updateProject({ ...project, references: [item, ...project.references] })
      }
      setNewTitle('')
      setNewSourceUrl('')
      setNewImageUrl('')
      setNewHighlight('')
      setAddingManual(false)
      notify(imageUrl && !coverCached ? '参考已保存在灵感板，封面未能缓存' : '已收入当前项目灵感板',
        imageUrl && !coverCached ? 'info' : 'success')
    } catch (error) {
      notifyError(error, '无法保存项目参考')
    } finally {
      setSavingManual(false)
    }
  }

  const suggestedQueries = [
    primaryDir?.toneKeywords.slice(0, 2).join(' ') || '极简木格栅 快闪空间',
    '商业中庭 快闪门头 灯光',
    '互动展陈 打卡装置',
    '展位 特装 极简灯光'
  ]

  return (
    <div className="@container h-full overflow-y-auto px-6 py-5 space-y-5 selectable">
      {/* Top Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(Object.keys(CATEGORY_META) as Array<ReferenceCategory | 'all'>).map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3 py-1 rounded-full text-[12px] transition-colors ${
                filter === cat
                  ? 'bg-[#225d4e] text-white font-medium'
                  : 'bg-black/[0.045] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.08] dark:hover:bg-white/[0.12]'
              }`}
            >
              {CATEGORY_META[cat]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPickerProjectId(project.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#225d4e] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1b4b3e]"
          >
            <Bookmark className="size-3.5" />
            从资产库引入
          </button>
          <button
            onClick={() => {
              setSearchOpen(!searchOpen)
              setConceptOpen(false)
              setAddingManual(false)
            }}
            aria-expanded={searchOpen}
            className={`${BUTTON_BASE} ${searchOpen ? BUTTON_ACTIVE : BUTTON_IDLE}`}
          >
            <Search className="w-3.5 h-3.5" />
            联网搜参考图
          </button>

          <button
            onClick={() => {
              setConceptOpen(!conceptOpen)
              setSearchOpen(false)
              setAddingManual(false)
            }}
            aria-expanded={conceptOpen}
            className={`${BUTTON_BASE} ${conceptOpen ? BUTTON_ACTIVE : BUTTON_IDLE}`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI 生成氛围图
          </button>

          <button
            onClick={() => {
              setAddingManual(!addingManual)
              setSearchOpen(false)
              setConceptOpen(false)
            }}
            aria-expanded={addingManual}
            className={`${BUTTON_BASE} ${addingManual ? BUTTON_ACTIVE : BUTTON_IDLE}`}
          >
            <Plus className="w-3.5 h-3.5" />
            手动收入
          </button>
        </div>
      </div>

      {/* Live Web Reference Image Search Panel */}
      {searchOpen && (
        <div className="rounded-2xl border border-[#225d4e]/30 bg-[#225d4e]/[0.03] dark:bg-emerald-500/5 p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                实时联网搜索空间与视觉参考图（零 API 门槛 · 一键本地缓存可嵌入 PPT）
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                支持中文关键词自动映射为建筑/展陈摄影检索词（如：东方木格栅、香氛快闪、极简展位灯光）
              </div>
            </div>
            <button
              onClick={() => setSearchOpen(false)}
              className="rounded-md p-1 text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-white/[0.12] dark:hover:text-zinc-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleWebSearch()
              }}
              placeholder="输入空间/材质/风格关键词，如：松木 格栅 宣纸 快闪空间…"
              className="flex-1 min-w-[260px] px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none focus:border-[#225d4e]"
            />
            <select
              value={searchCategory}
              onChange={(e) => setSearchCategory(e.target.value as ReferenceCategory)}
              className="px-2.5 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12px] outline-none"
            >
              <option value="spatial">归类：空间造型</option>
              <option value="facade">归类：门头与坪效</option>
              <option value="interaction">归类：互动机制</option>
              <option value="lighting">归类：灯光材质</option>
              <option value="graphic">归类：平面延展</option>
            </select>
            <button
              disabled={searching || !searchQuery.trim()}
              onClick={() => void handleWebSearch()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12.5px] font-medium"
            >
              {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              搜索参考图
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-zinc-400">推荐词：</span>
            {suggestedQueries.map((sq) => (
              <button
                key={sq}
                onClick={() => void handleWebSearch(sq)}
                className="px-2 py-0.5 rounded-full bg-white dark:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e] dark:hover:bg-white/[0.12]"
              >
                {sq}
              </button>
            ))}
          </div>

          {searchResults.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-1">
              {searchResults.map((cand) => {
                const thumbnail = cand.thumbnailUrl || cand.imageUrl
                const alreadyAdded = project.references.some((r) => (thumbnail && r.imageUrl === thumbnail) ||
                  (Boolean(cand.sourceUrl) && r.sourceUrl === cand.sourceUrl && r.title === cand.title))
                return (
                  <div
                    key={cand.id}
                    className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1D22] overflow-hidden flex flex-col"
                  >
                    <div className="h-32 bg-zinc-200 dark:bg-zinc-800 relative overflow-hidden">
                      {isReferenceImageSource(thumbnail) && <img
                        src={thumbnail}
                        alt={cand.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />}
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                      <div className="text-[11.5px] font-medium text-zinc-800 dark:text-zinc-100 line-clamp-2">
                        {cand.title}
                      </div>
                      <button
                        disabled={alreadyAdded || cachingId === cand.id}
                        onClick={() => void handleSaveCandidate(cand)}
                        className={`w-full py-1 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                          alreadyAdded
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[#225d4e] hover:bg-[#1b4b3e] text-white'
                        }`}
                      >
                        {cachingId === cand.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : alreadyAdded ? (
                          <>
                            <Check className="w-3 h-3" />
                            已收入灵感板
                          </>
                        ) : (
                          '+ 缓存并收入灵感板'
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

      {/* AI Concept Visual Generation Panel */}
      {conceptOpen && (
        <form
          onSubmit={handleGenerateConcept}
          className="rounded-2xl border border-[#225d4e]/30 bg-[#225d4e]/[0.03] dark:bg-emerald-500/5 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                AI 概念氛围图生成（独立生图模型路由 · 未配置生图 API 时自动检索高质量空间摄影兜底）
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                生成的图片自动保存至本地项目 `assets/` 目录，可直接用于 PPT 提案与发给 3D 设计师作参考
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConceptOpen(false)}
              className="rounded-md p-1 text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-white/[0.12] dark:hover:text-zinc-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-12 gap-2.5">
            <select
              value={conceptZone}
              onChange={(e) => setConceptZone(e.target.value)}
              className="col-span-4 px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12px] outline-none"
            >
              <option value="">全场主视觉氛围</option>
              {zones.map((z) => (
                <option key={z.id} value={z.name}>
                  空间分区：{z.name}
                </option>
              ))}
            </select>
            <input
              value={conceptPrompt}
              onChange={(e) => setConceptPrompt(e.target.value)}
              placeholder="补充画面氛围描述，如：浅胡桃木格栅与半透宣纸屏风、2700K暖光、微水泥地台…"
              className="col-span-6 px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none"
            />
            <button
              type="submit"
              disabled={isAgentRunning}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[12px] font-medium"
            >
              {isAgentRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              立即生成
            </button>
          </div>
        </form>
      )}

      {/* Manual Add Form */}
      {addingManual && (
        <form
          onSubmit={handleAddReference}
          className="rounded-2xl border border-[#225d4e]/30 bg-[#225d4e]/[0.03] dark:bg-emerald-500/5 p-4 space-y-3"
        >
          <div className="text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-100">
            手动添加参考案例或网络参考图链接
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="案例/参考图标题 *"
              className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none"
            />
            <input
              value={newSource}
              onChange={(e) => setNewSource(e.target.value)}
              placeholder="来源（如 小红书/Behance/数英）"
              className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as ReferenceCategory)}
              className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none"
            >
              <option value="spatial">空间造型</option>
              <option value="facade">门头与坪效</option>
              <option value="interaction">互动机制</option>
              <option value="lighting">灯光材质</option>
              <option value="graphic">平面延展</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              value={newImageUrl}
              onChange={(e) => setNewImageUrl(e.target.value)}
              placeholder="参考图直链 URL（可选）"
              className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none"
            />
            <input
              value={newSourceUrl}
              onChange={(e) => setNewSourceUrl(e.target.value)}
              placeholder="案例原文链接 URL（可选）"
              className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none"
            />
          </div>
          <textarea
            rows={2}
            value={newHighlight}
            onChange={(e) => setNewHighlight(e.target.value)}
            placeholder="核心借鉴要点（每行一条）"
            className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={savingManual}
              onClick={() => setAddingManual(false)}
              className="px-3 py-1.5 rounded-lg text-[12px] text-zinc-500 dark:text-zinc-400"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={savingManual}
              className="px-3.5 py-1.5 rounded-lg bg-[#225d4e] text-white text-[12px] font-medium disabled:opacity-50"
            >
              {savingManual ? '正在保存…' : '加入灵感板'}
            </button>
          </div>
        </form>
      )}

      {/* Moodboard Cards Grid */}
      {filtered.length === 0 ? (
        <div className="py-20 text-center text-zinc-400">
          <ImagePlus className="w-9 h-9 mx-auto mb-2 opacity-30" />
          <p className="text-[13px]">当前分类暂无案例参考，可点击上方「联网搜参考图」快速拉取高清视觉参考</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 @[560px]:grid-cols-2 @[880px]:grid-cols-3">
          {filtered.map((item) => {
            const linkedAsset = item.libraryItemId ? assetsById.get(item.libraryItemId) : undefined
            const paper = item.libraryKind === 'note' || Object.hasOwn(NOTE_COLORS, item.accentGradient ?? '')
            const originalRemoved = item.libraryKind === 'document' && !linkedAsset?.attachment
            const note = paper ? linkedAsset?.description || item.notes : originalRemoved ? item.notes : ''
            const promoting = promotingKeys.includes(originKey(project.id, item.id))
            const displaySrc = referenceImageSources(item).find((src) => !failedSrcs[src])
            const usingLocalCache = Boolean(displaySrc && displaySrc === item.localAssetUrl)
            const previewClass = paper ? NOTE_COLORS[noteColor(item.accentGradient)].paper
              : `bg-linear-to-br ${item.accentGradient || 'from-stone-800 via-zinc-700 to-emerald-950'} text-white`
            const paperHover = paper ? 'hover:bg-black/[0.07] dark:hover:bg-white/[0.12]' : 'hover:bg-white/15'
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1C1D22] overflow-hidden flex flex-col group"
              >
                {displaySrc ? (
                  <div className="h-48 relative bg-zinc-900 overflow-hidden">
                    <img
                      src={displaySrc}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedSrcs((prev) =>
                          prev[displaySrc] ? prev : { ...prev, [displaySrc]: true }
                        )
                      }
                      onClick={() => setLightboxId(item.id)}
                      className="w-full h-full object-cover cursor-zoom-in group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent pointer-events-none" />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-black/45 backdrop-blur-xs text-white">
                        {CATEGORY_META[item.category]}
                        {usingLocalCache ? ' · 本地缓存' : ''}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setLightboxId(item.id)}
                          title="大图预览"
                          className="p-1.5 rounded-full bg-black/35 text-white hover:bg-black/60"
                        >
                          <Maximize2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => toggleStar(item.id)}
                          title="标为本项目精选参考"
                          aria-pressed={item.isStarred}
                          className="p-1.5 rounded-full bg-black/35 text-white hover:bg-black/60"
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              item.isStarred ? 'fill-amber-300 text-amber-300' : ''
                            }`}
                          />
                        </button>
                        <button
                          onClick={() => removeRef(item.id)}
                          title="移出参考板"
                          className="p-1.5 rounded-full bg-black/35 text-white hover:bg-rose-600/80 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="absolute bottom-3 left-3 right-3 text-white font-semibold text-[13.5px] leading-snug line-clamp-2 pointer-events-none">
                      {item.title}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`flex h-32 flex-col justify-between overflow-hidden p-4 ${previewClass}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${paper ? 'bg-black/[0.055] dark:bg-white/[0.10]' : 'bg-white/15'}`}>
                        {CATEGORY_META[item.category]}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => toggleStar(item.id)}
                          title="标为本项目精选参考"
                          aria-pressed={item.isStarred}
                          className={`rounded-full p-1 ${paperHover}`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              item.isStarred ? 'fill-amber-400 text-amber-700 dark:text-amber-300' : ''
                            }`}
                          />
                        </button>
                        <button
                          onClick={() => removeRef(item.id)}
                          title="移出参考板"
                          className={`rounded-full p-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 ${paperHover}`}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="line-clamp-2 break-words text-[14px] font-semibold leading-snug">{item.title}</div>
                  </div>
                )}

                <div className="flex flex-1 flex-col gap-3 p-4">
                  {note && <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">{note}</p>}
                  {item.highlights.length > 0 && (
                    <ul className="space-y-1 text-[12px] text-zinc-600 dark:text-zinc-300 leading-relaxed list-disc pl-4">
                      {item.highlights.slice(0, 2).map((h, i) => <li key={i} className="line-clamp-2">{h}</li>)}
                    </ul>
                  )}

                  {/* Bound Tags + Collapsible Zone/Slide Binder (replaces noisy permanent dual selects) */}
                  <div className="mt-auto space-y-2 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1 min-w-0">
                        {item.linkedZone && (
                          <span className="px-2 py-0.5 rounded-md bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 font-medium truncate max-w-[140px]">
                            分区：{item.linkedZone}
                          </span>
                        )}
                        {project.deckSlides.some((s) => s.referenceIds.includes(item.id)) && (
                          <span className="px-2 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300">
                            已绑 PPT
                          </span>
                        )}
                        {!item.linkedZone && !project.deckSlides.some((s) => s.referenceIds.includes(item.id)) && (
                          <span className="text-zinc-400 truncate">{item.sourceName}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setBindingCardId((cur) => (cur === item.id ? null : item.id))}
                          className={`font-medium transition-colors ${
                            bindingCardId === item.id
                              ? 'text-[#225d4e] dark:text-emerald-300'
                              : 'text-zinc-500 hover:text-[#225d4e] dark:text-zinc-400 dark:hover:text-emerald-300'
                          }`}
                        >
                          {bindingCardId === item.id ? '收起关联' : '关联分区 / PPT'}
                        </button>
                        {item.sourceUrl && (
                          <button
                            type="button"
                            onClick={() => void window.aeStudio.openExternal(item.sourceUrl)}
                            className="inline-flex items-center gap-0.5 text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-400"
                            title="打开原文来源"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {bindingCardId === item.id && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <select
                          value={item.linkedZone}
                          onChange={(e) => updateRefZone(item.id, e.target.value)}
                          className="px-2 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[11.5px] text-zinc-700 dark:text-zinc-200 outline-none truncate"
                        >
                          <option value="">关联空间分区…</option>
                          {zones.map((z) => (
                            <option key={z.id} value={z.name}>
                              {z.name}
                            </option>
                          ))}
                        </select>
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              bindRefToSlide(item.id, e.target.value)
                              e.target.value = ''
                            }
                          }}
                          className="px-2 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-[11.5px] text-[#225d4e] dark:text-emerald-300 outline-none truncate"
                        >
                          <option value="">+ 绑定至 PPT 页…</option>
                          {project.deckSlides.map((s, idx) => (
                            <option key={s.id} value={s.id}>
                              P{idx + 1} · {s.slideType}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
                <footer className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-black/[0.06] px-4 py-2 text-[11px] dark:border-white/[0.07]">
                  {linkedAsset ? (
                    <button type="button" className="inline-flex items-center gap-1 rounded-md bg-[#225d4e]/10 px-1.5 py-0.5 font-medium text-[#225d4e] hover:underline dark:bg-emerald-500/15 dark:text-emerald-300" onClick={() => openLibrary({ assetId: linkedAsset.id, scope: 'library' })}>
                      <Check className="size-3.5" />已在资产库
                    </button>
                  ) : (
                    <button type="button" disabled={promoting} className="inline-flex items-center gap-1 font-medium text-[#225d4e] enabled:hover:underline disabled:opacity-60 dark:text-emerald-300" onClick={() => void promote(item.id)}>
                      {promoting ? <Loader2 className="size-3.5 animate-spin" /> : <Bookmark className="size-3.5" />}{promoting ? '沉淀中…' : '沉淀到资产库'}
                    </button>
                  )}
                  {linkedAsset?.summaryNotes.trim() && <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400" title={linkedAsset.summaryNotes}><NotebookPen className="size-3" />有批注</span>}
                  {linkedAsset && linkedAsset.thoughtLog.length > 0 && <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400"><MessageSquareText className="size-3" />{linkedAsset.thoughtLog.length} 条想法</span>}
                  {item.libraryKind === 'document' && (
                    linkedAsset?.attachment
                      ? <button type="button" className="ml-auto inline-flex items-center gap-1 rounded-md bg-violet-500/10 px-1.5 py-0.5 text-violet-700 hover:underline dark:text-violet-300" onClick={() => void openAssetFile(linkedAsset)}><FileText className="size-3" />打开文档</button>
                      : <span title="原件已从资产库移除，当前仅保留项目文本副本。" className="ml-auto inline-flex items-center gap-1 rounded-md bg-zinc-500/10 px-1.5 py-0.5 text-zinc-600 dark:text-zinc-300"><FileText className="size-3" />原文档已删除</span>
                  )}
                </footer>
              </div>
            )
          })}
        </div>
      )}

      {pickerProjectId === project.id && <LibraryPickerModal project={project} onClose={() => setPickerProjectId(undefined)} />}
      {lightboxId && lightboxImages.some(({ key }) => key === lightboxId) &&
        <AssetLightbox images={lightboxImages} activeKey={lightboxId} onChange={setLightboxId} onClose={() => setLightboxId(undefined)} />}
    </div>
  )
}
