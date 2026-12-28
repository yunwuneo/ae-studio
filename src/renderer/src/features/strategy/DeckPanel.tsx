import React, { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Check, FileSliders, Plus, Trash2 } from 'lucide-react'
import type { DeckSlide, Project } from '@shared/types'
import { UnderlineTabs } from '../../components/ui/UnderlineTabs'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

interface DeckPanelProps {
  project: Project
}

type DeckEditorTab = 'content' | 'visual' | 'notes'

export const DeckPanel: React.FC<DeckPanelProps> = ({ project }) => {
  const { selectedSlideId, setSelectedSlideId, updateProject } = useWorkspaceStore()
  const [editorTab, setEditorTab] = useState<DeckEditorTab>('content')

  const slides = [...project.deckSlides].sort((a, b) => a.orderIndex - b.orderIndex)
  const activeSlide = slides.find((s) => s.id === selectedSlideId) || slides[0] || null
  const activeSlideIdx = slides.findIndex((s) => s.id === activeSlide?.id)

  // Keynote-style ↑ / ↓ keyboard slide stepping when not editing inputs
  useEffect(() => {
    if (slides.length <= 1) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (
        document.querySelector(
          '[data-modal-overlay], [data-library-overlay], [data-slideover-drawer], [data-overflow-menu], [data-model-switcher]'
        )
      ) {
        return
      }
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowUp' && activeSlideIdx > 0) {
        e.preventDefault()
        setSelectedSlideId(slides[activeSlideIdx - 1].id)
      } else if (e.key === 'ArrowDown' && activeSlideIdx < slides.length - 1) {
        e.preventDefault()
        setSelectedSlideId(slides[activeSlideIdx + 1].id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [slides, activeSlideIdx, setSelectedSlideId])

  const updateSlide = (slideId: string, patch: Partial<DeckSlide>): void => {
    void updateProject({
      ...project,
      deckSlides: slides.map((s) => (s.id === slideId ? { ...s, ...patch } : s))
    })
  }

  const handleAddSlide = (): void => {
    const newSlide: DeckSlide = {
      id: `slide-${Date.now()}`,
      orderIndex: slides.length,
      slideType: '补充页',
      title: '新提案页面',
      subtitle: '',
      keyMessage: '提炼本页核心论点',
      bullets: ['要点 1', '要点 2'],
      layoutHint: '左文右图双栏排版',
      visualNotes: '',
      speakerNotes: '',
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
    void updateProject({
      ...project,
      deckSlides: copy.map((s, i) => ({ ...s, orderIndex: i }))
    })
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
      <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 space-y-3">
        <FileSliders className="w-6 h-6 opacity-35" />
        <p className="text-[13px]">暂无 PPT 页面</p>
        <button
          type="button"
          onClick={handleAddSlide}
          className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/50"
        >
          + 新增页面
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
    updateSlide(activeSlide.id, {
      referenceIds: exists
        ? activeSlide.referenceIds.filter((id) => id !== refId)
        : [refId, ...activeSlide.referenceIds]
    })
  }

  return (
    <div className="h-full flex overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Left Hairline Slide Rail (Zero duplicate export button) */}
      <div className="w-[228px] shrink-0 border-r border-black/[0.07] dark:border-white/[0.08] bg-white/60 dark:bg-[#141518] flex flex-col">
        <div className="h-10 shrink-0 px-3.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between">
          <span className="text-[12px] font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
            共 {slides.length} 页
          </span>
          <button
            type="button"
            onClick={handleAddSlide}
            title="新增一页"
            className="w-6 h-6 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center text-zinc-500"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {slides.map((s, idx) => {
            const isSelected = s.id === activeSlide?.id
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSlideId(s.id)}
                className={`ae-press relative w-full text-left px-3.5 py-2.5 ${
                  isSelected
                    ? 'bg-black/[0.055] dark:bg-white/[0.085]'
                    : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.04]'
                }`}
              >
                {isSelected && (
                  <span className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-r-full bg-[#225d4e] dark:bg-emerald-400" />
                )}
                <div className="flex items-center justify-between text-[10.5px] text-zinc-500 dark:text-zinc-400">
                  <span
                    className={`font-mono tabular-nums ${
                      isSelected ? 'text-[#225d4e] dark:text-emerald-300 font-semibold' : ''
                    }`}
                  >
                    P{String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="truncate ml-2">{s.slideType}</span>
                </div>
                <div className="text-[12px] font-medium text-zinc-800 dark:text-zinc-100 line-clamp-1 mt-0.5">
                  {s.title}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Right Local Scroll Preview + Editor */}
      {activeSlide && (
        <div className="flex-1 min-h-0 overflow-y-auto px-7 py-5 space-y-5 selectable">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2 text-[12px]">
              <span className="font-mono tabular-nums font-medium text-[#225d4e] dark:text-emerald-300">
                P{String(activeIdx + 1).padStart(2, '0')} / {slides.length}
              </span>
              <input
                value={activeSlide.slideType}
                onChange={(e) => updateSlide(activeSlide.id, { slideType: e.target.value })}
                className="px-2 py-0.5 rounded-md bg-transparent border border-black/[0.08] dark:border-white/[0.1] text-[12px] outline-none w-36 focus:border-[#225d4e]"
              />
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleMove(activeIdx, -1)}
                disabled={activeIdx === 0}
                className="p-1.5 rounded-md text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30"
                title="上移"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleMove(activeIdx, 1)}
                disabled={activeIdx === slides.length - 1}
                className="p-1.5 rounded-md text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30"
                title="下移"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(activeSlide.id)}
                className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                title="删除此页"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Flat Hairline 16:9 Slide Canvas with Crisp Slide Transition */}
          <div
            key={activeSlide.id}
            className={`ae-slide-enter aspect-[16/9] max-w-4xl mx-auto rounded-xl border p-8 flex flex-col justify-between overflow-hidden ${
              activeIdx === 0
                ? 'bg-[#17181B] border-zinc-700 text-white'
                : 'bg-white dark:bg-[#17181B] border-black/[0.09] dark:border-white/[0.1] text-zinc-900 dark:text-zinc-100'
            }`}
          >
            <div>
              <div className="flex items-center justify-between text-[11px] mb-3">
                <span
                  className={
                    activeIdx === 0
                      ? 'text-emerald-300 font-medium tabular-nums'
                      : 'text-[#225d4e] dark:text-emerald-400 font-medium tabular-nums'
                  }
                >
                  {String(activeIdx + 1).padStart(2, '0')} · {activeSlide.slideType}
                </span>
                <span
                  className={
                    activeIdx === 0 ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'
                  }
                >
                  {project.name}
                </span>
              </div>
              <h2 className="text-[21px] font-semibold leading-snug">{activeSlide.title}</h2>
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
                className={`mt-4 px-3.5 py-2 rounded-lg text-[12.5px] font-medium border ${
                  activeIdx === 0
                    ? 'bg-white/5 text-emerald-200 border-white/10'
                    : 'bg-[#225d4e]/[0.05] text-[#225d4e] dark:text-emerald-300 border-[#225d4e]/15'
                }`}
              >
                {activeSlide.keyMessage}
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
                  className={`col-span-4 rounded-lg overflow-hidden text-[11.5px] leading-relaxed flex flex-col border ${
                    activeIdx === 0
                      ? 'bg-white/5 border-white/10 text-zinc-300'
                      : 'bg-zinc-50 dark:bg-white/[0.03] border-black/[0.06] dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400'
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
                    <div className="font-medium mb-1">
                      {primaryLinkedImg ? primaryLinkedImg.title.slice(0, 18) : '版面参考'}
                    </div>
                    <div>{activeSlide.layoutHint}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10.5px] opacity-50 pt-3 border-t border-current/10 tabular-nums">
              <span>{project.name}</span>
              <span>
                {activeIdx + 1} / {slides.length}
              </span>
            </div>
          </div>

          {/* Hairline Tabbed Slide Editor with Gliding Underline */}
          <div className="max-w-4xl mx-auto pt-2 space-y-4">
            <UnderlineTabs
              ariaLabel="单页编辑区"
              value={editorTab}
              onChange={setEditorTab}
              options={[
                { value: 'content', label: '内容与要点' },
                {
                  value: 'visual',
                  label: '版式与配图',
                  badge: linkedRefs.length > 0 ? linkedRefs.length : undefined
                },
                { value: 'notes', label: '口播备注' }
              ]}
            />

            <div key={editorTab} className="ae-view-enter">

            {editorTab === 'content' && (
              <div className="space-y-3 text-[12.5px]">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    value={activeSlide.title}
                    onChange={(e) => updateSlide(activeSlide.id, { title: e.target.value })}
                    placeholder="页面标题"
                    className="px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] outline-none focus:border-[#225d4e]"
                  />
                  <input
                    value={activeSlide.subtitle}
                    onChange={(e) => updateSlide(activeSlide.id, { subtitle: e.target.value })}
                    placeholder="副标题"
                    className="px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] outline-none focus:border-[#225d4e]"
                  />
                </div>
                <input
                  value={activeSlide.keyMessage}
                  onChange={(e) => updateSlide(activeSlide.id, { keyMessage: e.target.value })}
                  placeholder="核心观点"
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] outline-none focus:border-[#225d4e]"
                />
                <textarea
                  rows={4}
                  value={activeSlide.bullets.join('\n')}
                  onChange={(e) =>
                    updateSlide(activeSlide.id, {
                      bullets: e.target.value.split('\n').filter((l) => l.trim().length > 0)
                    })
                  }
                  placeholder="要点（每行一条）"
                  className="w-full px-3 py-2 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] leading-relaxed outline-none focus:border-[#225d4e]"
                />
              </div>
            )}

            {editorTab === 'visual' && (
              <div className="space-y-3.5 text-[12.5px]">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    value={activeSlide.layoutHint}
                    onChange={(e) => updateSlide(activeSlide.id, { layoutHint: e.target.value })}
                    placeholder="版式建议"
                    className="px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] outline-none focus:border-[#225d4e]"
                  />
                  <input
                    value={activeSlide.visualNotes}
                    onChange={(e) => updateSlide(activeSlide.id, { visualNotes: e.target.value })}
                    placeholder="画面提示"
                    className="px-3 py-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] outline-none focus:border-[#225d4e]"
                  />
                </div>
                {project.references.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {project.references.map((ref) => {
                      const bound = activeSlide.referenceIds.includes(ref.id)
                      const thumb = ref.localAssetUrl || ref.imageUrl
                      return (
                        <button
                          key={ref.id}
                          type="button"
                          onClick={() => toggleSlideRef(ref.id)}
                          className={`ae-press inline-flex items-center gap-2 pr-2.5 pl-1 py-1 rounded-lg border text-[11.5px] ${
                            bound
                              ? 'border-[#225d4e] bg-[#225d4e]/[0.08] text-[#225d4e] dark:text-emerald-300 font-medium'
                              : 'border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#17181B] text-zinc-600 dark:text-zinc-300 hover:border-black/[0.18] dark:hover:border-white/[0.2]'
                          }`}
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={ref.title}
                              className="w-5 h-5 rounded object-cover shrink-0"
                            />
                          ) : (
                            <span className="w-5 h-5 rounded bg-zinc-200 dark:bg-zinc-700 shrink-0" />
                          )}
                          <span className="max-w-[150px] truncate">{ref.title}</span>
                          {bound && <Check className="w-3 h-3 shrink-0 ae-check-pop" />}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {editorTab === 'notes' && (
              <textarea
                rows={4}
                value={activeSlide.speakerNotes}
                onChange={(e) => updateSlide(activeSlide.id, { speakerNotes: e.target.value })}
                placeholder="演讲口播备注…"
                className="w-full px-3 py-2 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] text-[12.5px] leading-relaxed outline-none focus:border-[#225d4e]"
              />
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
