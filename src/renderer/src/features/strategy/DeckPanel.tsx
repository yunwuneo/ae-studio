import React, { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileSliders,
  Plus,
  Trash2
} from 'lucide-react'
import type { DeckSlide, Project } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

interface DeckPanelProps {
  project: Project
}

type DeckEditorTab = 'content' | 'visual' | 'notes'

export const DeckPanel: React.FC<DeckPanelProps> = ({ project }) => {
  const { selectedSlideId, setSelectedSlideId, updateProject, exportProject } = useWorkspaceStore()
  const [editorTab, setEditorTab] = useState<DeckEditorTab>('content')

  const slides = [...project.deckSlides].sort((a, b) => a.orderIndex - b.orderIndex)
  const activeSlide = slides.find((s) => s.id === selectedSlideId) || slides[0] || null

  const updateSlide = (slideId: string, patch: Partial<DeckSlide>): void => {
    const next = slides.map((s) => (s.id === slideId ? { ...s, ...patch } : s))
    void updateProject({ ...project, deckSlides: next })
  }

  const handleAddSlide = (): void => {
    const newSlide: DeckSlide = {
      id: `slide-${Date.now()}`,
      orderIndex: slides.length,
      slideType: '补充页',
      title: '新提案页面标题',
      subtitle: '页面副标题说明',
      keyMessage: '用一句话提炼本页核心论点',
      bullets: ['要点 1', '要点 2'],
      layoutHint: '左文右图双栏排版',
      visualNotes: '补充视觉配图或参考案例建议',
      speakerNotes: '向客户提案时的口播切入要点',
      referenceIds: []
    }
    void updateProject({ ...project, deckSlides: [...slides, newSlide] })
    setSelectedSlideId(newSlide.id)
  }

  const handleMove = (index: number, delta: -1 | 1): void => {
    const targetIdx = index + delta
    if (targetIdx < 0 || targetIdx >= slides.length) return
    const copy = [...slides]
    const [moved] = copy.splice(index, 1)
    copy.splice(targetIdx, 0, moved)
    const reindexed = copy.map((s, i) => ({ ...s, orderIndex: i }))
    void updateProject({ ...project, deckSlides: reindexed })
  }

  const handleDelete = (slideId: string): void => {
    const next = slides
      .filter((s) => s.id !== slideId)
      .map((s, i) => ({ ...s, orderIndex: i }))
    void updateProject({ ...project, deckSlides: next })
    setSelectedSlideId(next[0]?.id ?? null)
  }

  if (slides.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-zinc-400">
        <FileSliders className="w-9 h-9 mb-2 opacity-30" />
        <p className="text-[13px] mb-3">暂无 PPT 提案页面，可先生成策略创意或手动添加第一页</p>
        <button
          onClick={handleAddSlide}
          className="px-3.5 py-1.5 rounded-lg bg-[#225d4e] text-white text-[12.5px] font-medium"
        >
          + 添加第一页提案大纲
        </button>
      </div>
    )
  }

  const activeIdx = slides.findIndex((s) => s.id === activeSlide?.id)
  const linkedRefs = activeSlide
    ? activeSlide.referenceIds
        .map((id) => project.references.find((r) => r.id === id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
    : []
  const primaryLinkedImg = linkedRefs.find((r) => Boolean(r.localAssetUrl || r.imageUrl))

  const toggleSlideRef = (refId: string): void => {
    if (!activeSlide) return
    const exists = activeSlide.referenceIds.includes(refId)
    const nextIds = exists
      ? activeSlide.referenceIds.filter((id) => id !== refId)
      : [refId, ...activeSlide.referenceIds]
    updateSlide(activeSlide.id, { referenceIds: nextIds })
  }

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left Keynote-style Slide Rail */}
      <div className="w-[248px] shrink-0 border-r border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#16171B] flex flex-col">
        <div className="px-3.5 py-2.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between">
          <span className="text-[12px] font-semibold text-zinc-700 dark:text-zinc-200">
            提案页面 ({slides.length} 页)
          </span>
          <button
            onClick={handleAddSlide}
            title="新增一页"
            className="w-6 h-6 rounded-md bg-black/[0.05] dark:bg-white/[0.08] hover:bg-[#225d4e] hover:text-white flex items-center justify-center text-zinc-600 dark:text-zinc-300 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {slides.map((s, idx) => {
            const isSelected = s.id === activeSlide?.id
            return (
              <div
                key={s.id}
                onClick={() => setSelectedSlideId(s.id)}
                className={`cursor-pointer rounded-xl p-2.5 border transition-all ${
                  isSelected
                    ? 'border-[#225d4e] bg-white dark:bg-[#22242C] shadow-xs ring-1 ring-[#225d4e]/20'
                    : 'border-black/[0.06] dark:border-white/[0.07] bg-white/70 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1">
                  <span className="font-mono font-semibold text-[#225d4e] dark:text-emerald-400">
                    P{String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="truncate ml-1.5">{s.slideType}</span>
                </div>
                <div className="text-[12px] font-medium text-zinc-800 dark:text-zinc-100 line-clamp-2 leading-snug">
                  {s.title}
                </div>
              </div>
            )
          })}
        </div>

        <div className="p-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
          <button
            onClick={() => void exportProject('pptx')}
            className="w-full py-2 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            导出可编辑 .pptx 提案
          </button>
        </div>
      </div>

      {/* Right Live 16:9 Preview + Structured Editor */}
      {activeSlide && (
        <div className="flex-1 overflow-y-auto px-7 py-5 space-y-5 selectable bg-[#F7F7F5] dark:bg-[#121316]">
          {/* Slide Action Toolbar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#225d4e]/10 text-[#225d4e] dark:text-emerald-300 text-[11.5px] font-mono font-semibold">
                P{String(activeIdx + 1).padStart(2, '0')} / {slides.length}
              </span>
              <input
                value={activeSlide.slideType}
                onChange={(e) => updateSlide(activeSlide.id, { slideType: e.target.value })}
                className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12px] font-medium outline-none w-40"
              />
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => handleMove(activeIdx, -1)}
                disabled={activeIdx === 0}
                className="p-1.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1D22] disabled:opacity-35"
                title="上移一页"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleMove(activeIdx, 1)}
                disabled={activeIdx === slides.length - 1}
                className="p-1.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1D22] disabled:opacity-35"
                title="下移一页"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleDelete(activeSlide.id)}
                className="p-1.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1D22] text-zinc-400 hover:text-red-500 ml-1"
                title="删除此页"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Visual 16:9 Slide Preview Card */}
          <div
            className={`aspect-[16/9] max-w-4xl mx-auto rounded-2xl border shadow-md p-8 flex flex-col justify-between overflow-hidden ${
              activeIdx === 0
                ? 'bg-[#1A1C1F] border-zinc-700 text-white'
                : 'bg-white dark:bg-[#1C1D22] border-black/[0.08] dark:border-white/[0.1] text-zinc-900 dark:text-zinc-100'
            }`}
          >
            <div>
              <div className="flex items-center justify-between text-[11px] mb-3">
                <span
                  className={
                    activeIdx === 0
                      ? 'text-emerald-300 font-semibold tracking-wider uppercase'
                      : 'text-[#225d4e] dark:text-emerald-400 font-semibold'
                  }
                >
                  {String(activeIdx + 1).padStart(2, '0')} · {activeSlide.slideType}
                </span>
                <span className={activeIdx === 0 ? 'text-zinc-400' : 'text-zinc-400'}>
                  {project.name}
                </span>
              </div>
              <h2 className="text-[22px] font-bold leading-snug">{activeSlide.title}</h2>
              {activeSlide.subtitle && (
                <p
                  className={`text-[13px] mt-1 ${
                    activeIdx === 0 ? 'text-zinc-300' : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {activeSlide.subtitle}
                </p>
              )}

              <div
                className={`mt-4 px-4 py-2.5 rounded-xl text-[13px] font-medium ${
                  activeIdx === 0
                    ? 'bg-white/10 text-emerald-200 border border-white/10'
                    : 'bg-[#225d4e]/[0.07] text-[#225d4e] dark:text-emerald-300 border border-[#225d4e]/15'
                }`}
              >
                核心观点：{activeSlide.keyMessage}
              </div>

              <div className="mt-4 grid grid-cols-12 gap-4">
                <ul
                  className={`col-span-8 space-y-2 text-[12.5px] leading-relaxed list-disc pl-4 ${
                    activeIdx === 0 ? 'text-zinc-200' : 'text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {activeSlide.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
                <div
                  className={`col-span-4 rounded-xl overflow-hidden text-[11.5px] leading-relaxed flex flex-col ${
                    activeIdx === 0
                      ? 'bg-white/5 border border-white/10 text-zinc-300'
                      : 'bg-zinc-50 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {primaryLinkedImg && (
                    <div className="h-28 w-full bg-zinc-900 overflow-hidden shrink-0">
                      <img
                        src={primaryLinkedImg.localAssetUrl || primaryLinkedImg.imageUrl}
                        alt={primaryLinkedImg.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-3">
                    <div className="font-semibold mb-1 opacity-85">
                      {primaryLinkedImg ? `绑定参考：${primaryLinkedImg.title.slice(0, 18)}` : '版面与视觉参考'}
                    </div>
                    <div>{activeSlide.layoutHint}</div>
                    <div className="mt-1 opacity-80 line-clamp-3">{activeSlide.visualNotes}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10.5px] opacity-55 pt-3 border-t border-current/10">
              <span>AE Studio · 客策一体提案</span>
              <span>
                {activeIdx + 1} / {slides.length}
              </span>
            </div>
          </div>

          {/* Compact Tabbed Editor (keeps 16:9 slide preview visible above!) */}
          <div className="max-w-4xl mx-auto rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1C1D22] overflow-hidden">
            <div className="px-5 py-2.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 bg-zinc-50/60 dark:bg-white/[0.02]">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] text-[12px]">
                {(
                  [
                    { key: 'content', label: '内容与要点' },
                    { key: 'visual', label: `配图与版式${linkedRefs.length ? ` (${linkedRefs.length})` : ''}` },
                    { key: 'notes', label: '演讲口播' }
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setEditorTab(t.key)}
                    className={`px-3 py-1 rounded-md transition-all ${
                      editorTab === t.key
                        ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-medium shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-zinc-400">修改实时同步到上方预览</span>
            </div>

            <div className="p-5 space-y-4">
              {editorTab === 'content' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11.5px] font-medium text-zinc-500 mb-1">
                        页面主标题
                      </label>
                      <input
                        value={activeSlide.title}
                        onChange={(e) => updateSlide(activeSlide.id, { title: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none focus:border-[#225d4e]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-zinc-500 mb-1">
                        页面副标题
                      </label>
                      <input
                        value={activeSlide.subtitle}
                        onChange={(e) => updateSlide(activeSlide.id, { subtitle: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none focus:border-[#225d4e]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-medium text-zinc-500 mb-1">
                      核心论点（Key Message）
                    </label>
                    <input
                      value={activeSlide.keyMessage}
                      onChange={(e) => updateSlide(activeSlide.id, { keyMessage: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[13px] outline-none focus:border-[#225d4e]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-medium text-zinc-500 mb-1">
                      页面核心要点（每行一条）
                    </label>
                    <textarea
                      rows={4}
                      value={activeSlide.bullets.join('\n')}
                      onChange={(e) =>
                        updateSlide(activeSlide.id, {
                          bullets: e.target.value.split('\n').filter((l) => l.trim().length > 0)
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12.5px] leading-relaxed outline-none focus:border-[#225d4e]"
                    />
                  </div>
                </>
              )}

              {editorTab === 'visual' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11.5px] font-medium text-zinc-500 mb-1">
                        版式排版建议
                      </label>
                      <input
                        value={activeSlide.layoutHint}
                        onChange={(e) => updateSlide(activeSlide.id, { layoutHint: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12.5px] outline-none focus:border-[#225d4e]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-medium text-zinc-500 mb-1">
                        视觉画面提示
                      </label>
                      <input
                        value={activeSlide.visualNotes}
                        onChange={(e) => updateSlide(activeSlide.id, { visualNotes: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12.5px] outline-none focus:border-[#225d4e]"
                      />
                    </div>
                  </div>

                  {project.references.length > 0 && (
                    <div>
                      <label className="block text-[11.5px] font-medium text-zinc-500 mb-1.5">
                        绑定灵感板参考图（导出 .pptx 时自动嵌入本页右侧）
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {project.references.map((ref) => {
                          const bound = activeSlide.referenceIds.includes(ref.id)
                          const thumb = ref.localAssetUrl || ref.imageUrl
                          return (
                            <button
                              key={ref.id}
                              type="button"
                              onClick={() => toggleSlideRef(ref.id)}
                              className={`inline-flex items-center gap-2 pr-2.5 pl-1 py-1 rounded-lg border text-[11.5px] transition-all ${
                                bound
                                  ? 'border-[#225d4e] bg-[#225d4e]/10 text-[#225d4e] dark:text-emerald-300 font-medium'
                                  : 'border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.03] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50'
                              }`}
                            >
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={ref.title}
                                  className="w-6 h-6 rounded object-cover shrink-0"
                                />
                              ) : (
                                <span className="w-6 h-6 rounded bg-zinc-300 dark:bg-zinc-700 inline-block shrink-0" />
                              )}
                              <span className="max-w-[160px] truncate">{ref.title}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {editorTab === 'notes' && (
                <div>
                  <label className="block text-[11.5px] font-medium text-zinc-500 mb-1.5">
                    提案演讲口播备注（导出 PPT 时自动写入演讲者备注栏）
                  </label>
                  <textarea
                    rows={4}
                    value={activeSlide.speakerNotes}
                    onChange={(e) => updateSlide(activeSlide.id, { speakerNotes: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-black/[0.09] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[12.5px] leading-relaxed outline-none focus:border-[#225d4e]"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
