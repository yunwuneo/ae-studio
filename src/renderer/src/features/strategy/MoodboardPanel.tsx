import React, { useState } from 'react'
import {
  Check,
  ExternalLink,
  ImagePlus,
  Loader2,
  Maximize2,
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

interface MoodboardPanelProps {
  project: Project
}

const CATEGORY_META: Record<ReferenceCategory | 'all', string> = {
  all: '全部参考',
  spatial: '空间造型',
  facade: '门头与坪效',
  interaction: '互动机制',
  lighting: '灯光材质',
  graphic: '平面延展'
}

export const MoodboardPanel: React.FC<MoodboardPanelProps> = ({ project }) => {
  const { updateProject, replaceProjectState, runAgentTask, isAgentRunning, notify } =
    useWorkspaceStore()

  const [filter, setFilter] = useState<ReferenceCategory | 'all'>('all')
  const [addingManual, setAddingManual] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [conceptOpen, setConceptOpen] = useState(false)
  const [lightboxItem, setLightboxItem] = useState<ReferenceItem | null>(null)
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({})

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
      const { project: updated } = await window.aeStudio.cacheReferenceToProject({
        projectId: project.id,
        candidate,
        category: searchCategory,
        linkedZone: conceptZone || zones[0]?.name || ''
      })
      replaceProjectState(updated)
      notify(`已将「${candidate.title.slice(0, 24)}」缓存至本地灵感板`, 'success')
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
    void updateProject({ ...project, references: next })
  }

  const updateRefZone = (refId: string, linkedZone: string): void => {
    const next = project.references.map((r) => (r.id === refId ? { ...r, linkedZone } : r))
    void updateProject({ ...project, references: next })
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
    void updateProject({ ...project, deckSlides: nextSlides })
    const targetSlide = project.deckSlides.find((s) => s.id === slideId)
    notify(`已关联至 PPT「${targetSlide?.title.slice(0, 18) || '选定页'}」，导出时自动嵌入`, 'success')
  }

  const removeRef = (refId: string): void => {
    void updateProject({
      ...project,
      references: project.references.filter((r) => r.id !== refId)
    })
  }

  const handleAddReference = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!newTitle.trim()) return
    const item: ReferenceItem = {
      id: `ref-${Date.now()}`,
      type: newImageUrl.trim() ? 'visual_ref' : 'case_study',
      title: newTitle.trim(),
      sourceName: newSource.trim() || '网络收集',
      sourceUrl: newSourceUrl.trim(),
      imageUrl: newImageUrl.trim(),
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
    void updateProject({
      ...project,
      references: [item, ...project.references]
    })
    setNewTitle('')
    setNewSourceUrl('')
    setNewImageUrl('')
    setNewHighlight('')
    setAddingManual(false)
    notify('已收入当前项目灵感板并收藏至个人资产库', 'success')
  }

  const suggestedQueries = [
    primaryDir?.toneKeywords.slice(0, 2).join(' ') || '极简木格栅 快闪空间',
    '商业中庭 快闪门头 灯光',
    '互动展陈 打卡装置',
    '展位 特装 极简灯光'
  ]

  return (
    <div className="h-full overflow-y-auto px-6 py-5 space-y-5 selectable">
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
                  : 'bg-black/[0.045] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.08]'
              }`}
            >
              {CATEGORY_META[cat]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setSearchOpen(!searchOpen)
              setConceptOpen(false)
              setAddingManual(false)
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
              searchOpen
                ? 'bg-[#225d4e] text-white'
                : 'border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] hover:border-[#225d4e] text-zinc-700 dark:text-zinc-200'
            }`}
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
              conceptOpen
                ? 'bg-[#225d4e] text-white'
                : 'border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] hover:border-[#225d4e] text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI 生成概念氛围图
          </button>

          <button
            onClick={() => {
              setAddingManual(!addingManual)
              setSearchOpen(false)
              setConceptOpen(false)
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] hover:border-[#225d4e] text-[12px] text-zinc-700 dark:text-zinc-200"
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
              <div className="text-[11px] text-zinc-500">
                支持中文关键词自动映射为建筑/展陈摄影检索词（如：东方木格栅、香氛快闪、极简展位灯光）
              </div>
            </div>
            <button
              onClick={() => setSearchOpen(false)}
              className="p-1 rounded-md text-zinc-400 hover:text-zinc-700"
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
                className="px-2 py-0.5 rounded-full bg-white dark:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]"
              >
                {sq}
              </button>
            ))}
          </div>

          {searchResults.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-1">
              {searchResults.map((cand) => {
                const alreadyAdded = project.references.some((r) => r.imageUrl === cand.imageUrl)
                return (
                  <div
                    key={cand.id}
                    className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1D22] overflow-hidden flex flex-col"
                  >
                    <div className="h-32 bg-zinc-200 dark:bg-zinc-800 relative overflow-hidden">
                      <img
                        src={cand.thumbnailUrl || cand.imageUrl}
                        alt={cand.title}
                        className="w-full h-full object-cover"
                      />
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
              <div className="text-[11px] text-zinc-500">
                生成的图片自动保存至本地项目 `assets/` 目录，可直接用于 PPT 提案与发给 3D 设计师作参考
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConceptOpen(false)}
              className="p-1 text-zinc-400 hover:text-zinc-700"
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
              placeholder="参考图直链 URL（可选，支持预览）"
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
              onClick={() => setAddingManual(false)}
              className="px-3 py-1.5 rounded-lg text-[12px] text-zinc-500"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-[#225d4e] text-white text-[12px] font-medium"
            >
              加入灵感板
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const candidates = [item.localAssetUrl, item.imageUrl].filter(
              (src): src is string => Boolean(src) && !failedSrcs[src]
            )
            const displaySrc = candidates[0] || ''
            const usingLocalCache = Boolean(displaySrc && displaySrc === item.localAssetUrl)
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
                      onError={() =>
                        setFailedSrcs((prev) =>
                          prev[displaySrc] ? prev : { ...prev, [displaySrc]: true }
                        )
                      }
                      onClick={() => setLightboxItem(item)}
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
                          onClick={() => setLightboxItem(item)}
                          title="大图预览"
                          className="p-1.5 rounded-full bg-black/35 text-white hover:bg-black/60"
                        >
                          <Maximize2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => toggleStar(item.id)}
                          title="收藏至个人灵感库"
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
                          className="p-1.5 rounded-full bg-black/35 text-white hover:bg-red-600/80 opacity-0 group-hover:opacity-100 transition-opacity"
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
                    className={`h-32 p-4 flex flex-col justify-between bg-gradient-to-br ${
                      item.accentGradient || 'from-stone-800 via-zinc-700 to-emerald-950'
                    } text-white`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-white/15 backdrop-blur-xs">
                        {CATEGORY_META[item.category]}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => toggleStar(item.id)}
                          title="收藏到个人灵感库"
                          className="p-1 rounded-full hover:bg-white/15"
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              item.isStarred ? 'fill-amber-300 text-amber-300' : 'text-white/75'
                            }`}
                          />
                        </button>
                        <button
                          onClick={() => removeRef(item.id)}
                          title="移出参考板"
                          className="p-1 rounded-full hover:bg-white/15 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-white/75" />
                        </button>
                      </div>
                    </div>
                    <div className="text-[14px] font-semibold leading-snug">{item.title}</div>
                  </div>
                )}

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <ul className="space-y-1.5 text-[12px] text-zinc-600 dark:text-zinc-300 leading-relaxed list-disc pl-4">
                    {item.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>

                  {/* Bind Zone & Bind Slide Controls */}
                  <div className="space-y-2 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={item.linkedZone}
                        onChange={(e) => updateRefZone(item.id, e.target.value)}
                        className="px-2 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[11px] text-zinc-600 dark:text-zinc-300 outline-none truncate"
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
                        className="px-2 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[11px] text-[#225d4e] dark:text-emerald-300 outline-none truncate"
                      >
                        <option value="">+ 绑定至 PPT 页…</option>
                        {project.deckSlides.map((s, idx) => (
                          <option key={s.id} value={s.id}>
                            P{idx + 1} · {s.slideType}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span className="truncate">{item.sourceName}</span>
                      {item.sourceUrl && (
                        <button
                          onClick={() => void window.aeStudio.openExternal(item.sourceUrl)}
                          className="inline-flex items-center gap-1 hover:text-[#225d4e] dark:hover:text-emerald-400 shrink-0"
                        >
                          来源
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* macOS Quick Look Style Lightbox */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-6"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="max-w-4xl w-full rounded-2xl overflow-hidden bg-zinc-950 border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-white/10 text-white">
              <div className="text-[13px] font-semibold truncate">{lightboxItem.title}</div>
              <button
                onClick={() => setLightboxItem(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-zinc-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[72vh] flex items-center justify-center bg-black">
              <img
                src={
                  (lightboxItem.localAssetUrl && !failedSrcs[lightboxItem.localAssetUrl]
                    ? lightboxItem.localAssetUrl
                    : lightboxItem.imageUrl) || ''
                }
                alt={lightboxItem.title}
                className="max-h-[72vh] w-auto object-contain"
              />
            </div>
            <div className="px-4 py-3 text-[12px] text-zinc-300 flex items-center justify-between">
              <span>{lightboxItem.highlights.join(' · ')}</span>
              <span className="text-zinc-500 ml-3 shrink-0">{lightboxItem.sourceName}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
