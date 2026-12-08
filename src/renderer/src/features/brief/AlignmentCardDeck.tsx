import React, { useEffect, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Clock3,
  HelpCircle,
  Info,
  LayoutList,
  Pencil,
  Plus,
  Square,
  SquareStack,
  Trash2,
  X
} from 'lucide-react'
import type { AlignmentQuestion, AlignmentSelectionMode } from '@shared/types'

interface AlignmentCardDeckProps {
  questions: AlignmentQuestion[]
  onUpdateQuestion: (qId: string, updater: (q: AlignmentQuestion) => AlignmentQuestion) => void
  onAddQuestion: () => string
  onRemoveQuestion: (qId: string) => void
}

const MULTI_SELECT_CUE = /多选|可多选|哪些|组合|叠加|同时包含|分别需要|均需|搭配/
const ASK_CLIENT_CUE = /待.*确认|向客户确认|问客户|待客户/

export function resolveSelectionMode(q: AlignmentQuestion): AlignmentSelectionMode {
  if (q.selectionMode === 'single' || q.selectionMode === 'multiple') {
    return q.selectionMode
  }
  if (q.selectedOptions.length > 1) {
    return 'multiple'
  }
  return MULTI_SELECT_CUE.test(q.question) ? 'multiple' : 'single'
}

function deriveStatus(
  selectedOptions: string[],
  customAnswer: string,
  mode: AlignmentSelectionMode
): AlignmentQuestion['status'] {
  const hasCustom = customAnswer.trim().length > 0
  if (selectedOptions.length === 0 && !hasCustom) return 'pending'
  if (
    (mode === 'single' && selectedOptions[0] && ASK_CLIENT_CUE.test(selectedOptions[0])) ||
    (selectedOptions.length > 0 && selectedOptions.every((o) => ASK_CLIENT_CUE.test(o)) && !hasCustom)
  ) {
    return 'ask_client'
  }
  return 'answered'
}

export const AlignmentCardDeck: React.FC<AlignmentCardDeckProps> = ({
  questions,
  onUpdateQuestion,
  onAddQuestion,
  onRemoveQuestion
}) => {
  const [viewMode, setViewMode] = useState<'deck' | 'list'>('deck')
  const [activeIndex, setActiveIndex] = useState(0)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newOptionDraft, setNewOptionDraft] = useState('')
  const [customDrafts, setCustomDrafts] = useState<Record<string, string>>({})

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const lastWheelNavRef = useRef<number>(0)
  const flushTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  const count = questions.length
  const safeIndex = count === 0 ? 0 : Math.min(activeIndex, count - 1)
  const currentQ = questions[safeIndex]

  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(count - 1)
    }
  }, [activeIndex, count])

  // Sync local custom drafts cleanly when questions change externally (e.g. re-decode or switch project)
  useEffect(() => {
    setCustomDrafts((prev) => {
      const next: Record<string, string> = {}
      for (const q of questions) {
        next[q.id] = prev[q.id] !== undefined && flushTimersRef.current[q.id] ? prev[q.id] : q.customAnswer
      }
      return next
    })
  }, [questions])

  useEffect(() => {
    return () => {
      Object.values(flushTimersRef.current).forEach((t) => clearTimeout(t))
    }
  }, [])

  const answeredCount = questions.filter((q) => q.status === 'answered').length
  const askClientCount = questions.filter((q) => q.status === 'ask_client').length
  const handledCount = answeredCount + askClientCount
  const progressPct = count > 0 ? Math.round((handledCount / count) * 100) : 0

  const goPrev = (): void => setActiveIndex((i) => Math.max(0, i - 1))
  const goNext = (): void => setActiveIndex((i) => Math.min(count - 1, i + 1))

  const nextPendingIndex = questions.findIndex(
    (q, idx) => idx > safeIndex && q.status === 'pending'
  )
  const firstPendingIndex = questions.findIndex((q) => q.status === 'pending')
  const targetPendingIndex = nextPendingIndex >= 0 ? nextPendingIndex : firstPendingIndex

  const handleToggleOption = (q: AlignmentQuestion, opt: string): void => {
    const mode = resolveSelectionMode(q)
    const customVal = customDrafts[q.id] ?? q.customAnswer
    onUpdateQuestion(q.id, (cur) => {
      const exists = cur.selectedOptions.includes(opt)
      let nextSel: string[]
      if (mode === 'single') {
        nextSel = exists ? [] : [opt]
      } else {
        nextSel = exists
          ? cur.selectedOptions.filter((o) => o !== opt)
          : [...cur.selectedOptions, opt]
      }
      return {
        ...cur,
        selectionMode: mode,
        selectedOptions: nextSel,
        customAnswer: customVal,
        status: deriveStatus(nextSel, customVal, mode)
      }
    })
  }

  const handleToggleMode = (q: AlignmentQuestion): void => {
    const curMode = resolveSelectionMode(q)
    const nextMode: AlignmentSelectionMode = curMode === 'single' ? 'multiple' : 'single'
    const customVal = customDrafts[q.id] ?? q.customAnswer
    onUpdateQuestion(q.id, (cur) => {
      const nextSel = nextMode === 'single' ? cur.selectedOptions.slice(0, 1) : cur.selectedOptions
      return {
        ...cur,
        selectionMode: nextMode,
        selectedOptions: nextSel,
        status: deriveStatus(nextSel, customVal, nextMode)
      }
    })
  }

  const handleCustomChange = (q: AlignmentQuestion, val: string): void => {
    setCustomDrafts((prev) => ({ ...prev, [q.id]: val }))
    if (flushTimersRef.current[q.id]) {
      clearTimeout(flushTimersRef.current[q.id])
    }
    const mode = resolveSelectionMode(q)
    flushTimersRef.current[q.id] = setTimeout(() => {
      delete flushTimersRef.current[q.id]
      onUpdateQuestion(q.id, (cur) => ({
        ...cur,
        customAnswer: val,
        status:
          cur.status === 'ask_client' && !val.trim()
            ? 'ask_client'
            : deriveStatus(cur.selectedOptions, val, mode)
      }))
    }, 280)
  }

  const flushCustomImmediately = (q: AlignmentQuestion): void => {
    if (flushTimersRef.current[q.id]) {
      clearTimeout(flushTimersRef.current[q.id])
      delete flushTimersRef.current[q.id]
    }
    const val = customDrafts[q.id] ?? q.customAnswer
    if (val === q.customAnswer) return
    const mode = resolveSelectionMode(q)
    onUpdateQuestion(q.id, (cur) => ({
      ...cur,
      customAnswer: val,
      status:
        cur.status === 'ask_client' && !val.trim()
          ? 'ask_client'
          : deriveStatus(cur.selectedOptions, val, mode)
    }))
  }

  const handleAdd = (): void => {
    const newId = onAddQuestion()
    setViewMode('deck')
    setActiveIndex(count)
    setEditingId(newId)
    setNewOptionDraft('')
  }

  const handleAddOption = (q: AlignmentQuestion): void => {
    const trimmed = newOptionDraft.trim()
    if (!trimmed) return
    setNewOptionDraft('')
    if (q.suggestedOptions.includes(trimmed)) return
    onUpdateQuestion(q.id, (cur) => ({
      ...cur,
      suggestedOptions: [...cur.suggestedOptions, trimmed]
    }))
  }

  const handleDeckKeyDown = (e: React.KeyboardEvent): void => {
    if (viewMode !== 'deck' || count <= 1) return
    const tag = (e.target as HTMLElement)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      goPrev()
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      goNext()
    }
  }

  const handlePointerDown = (e: React.PointerEvent): void => {
    const tag = (e.target as HTMLElement)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    pointerStartRef.current = { x: e.clientX, y: e.clientY }
  }

  const handlePointerUp = (e: React.PointerEvent): void => {
    const start = pointerStartRef.current
    pointerStartRef.current = null
    if (!start || count <= 1) return
    if (window.getSelection()?.toString().trim()) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goNext()
      else goPrev()
    }
  }

  const handleWheel = (e: React.WheelEvent): void => {
    if (viewMode !== 'deck' || count <= 1) return
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2 || Math.abs(e.deltaX) < 26) return
    const now = Date.now()
    if (now - lastWheelNavRef.current < 420) return
    lastWheelNavRef.current = now
    if (e.deltaX > 0) goNext()
    else goPrev()
  }

  return (
    <section
      tabIndex={0}
      onKeyDown={handleDeckKeyDown}
      className="outline-none space-y-3"
      aria-label="人机信息对齐清单"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <h3 className="text-[14.5px] font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 shrink-0">
            <HelpCircle className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
            人机信息对齐清单
          </h3>

          {count > 0 && (
            <div className="flex items-center gap-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
              <div className="w-20 h-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden hidden sm:block">
                <div
                  className="h-full rounded-full bg-[#225d4e] dark:bg-emerald-400 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="tabular-nums whitespace-nowrap">
                已处理 <strong className="font-semibold text-zinc-800 dark:text-zinc-100">{handledCount}</strong> / {count}
              </span>
              {askClientCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10.5px] font-medium whitespace-nowrap">
                  {askClientCount} 项待问客户
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {count > 0 && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.04] dark:border-white/[0.06] text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('deck')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition-all ${
                  viewMode === 'deck'
                    ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-medium shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <SquareStack className="w-3 h-3" />
                卡片
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition-all ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-medium shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <LayoutList className="w-3 h-3" />
                总览
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#1E2026] text-[11.5px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e] hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            新增对齐项
          </button>
        </div>
      </div>

      {count === 0 ? (
        <div className="rounded-xl border border-dashed border-black/[0.12] dark:border-white/[0.12] px-5 py-8 text-center text-[12.5px] text-zinc-400">
          暂无对齐问题，可点击右上角「新增对齐项」或让右侧 Agent 补充追问。
        </div>
      ) : viewMode === 'deck' ? (
        <div className="space-y-2.5">
          {/* Stepper Pills Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {questions.map((q, idx) => {
              const isActive = idx === safeIndex
              const isAnswered = q.status === 'answered'
              const isAsk = q.status === 'ask_client'
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  title={`Q${idx + 1} · ${q.category}：${q.question}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] transition-all shrink-0 border ${
                    isActive
                      ? 'bg-[#225d4e] border-[#225d4e] text-white font-medium shadow-xs'
                      : isAnswered
                        ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:border-emerald-500/50'
                        : isAsk
                          ? 'bg-amber-50/90 dark:bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300 hover:border-amber-500/50'
                          : 'bg-zinc-50 dark:bg-white/[0.04] border-black/[0.08] dark:border-white/[0.09] text-zinc-500 dark:text-zinc-400 hover:border-zinc-400/60'
                  }`}
                >
                  {isAnswered ? (
                    <CheckCircle2 className={`w-3 h-3 ${isActive ? 'text-emerald-200' : ''}`} />
                  ) : isAsk ? (
                    <Clock3 className={`w-3 h-3 ${isActive ? 'text-amber-200' : ''}`} />
                  ) : (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isActive ? 'bg-white' : 'bg-zinc-300 dark:bg-zinc-600'
                      }`}
                    />
                  )}
                  <span className="tabular-nums">Q{idx + 1}</span>
                  {isActive && (
                    <span className="text-[10.5px] opacity-85 max-w-[110px] truncate">
                      · {q.category}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Horizontal Swipeable Card Track */}
          <div
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onWheel={handleWheel}
            className="rounded-2xl border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#1A1C21] shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden"
          >
            <div
              className="flex transition-transform duration-300 ease-out will-change-transform items-start"
              style={{ transform: `translateX(-${safeIndex * 100}%)` }}
            >
              {questions.map((q, idx) => {
                const mode = resolveSelectionMode(q)
                const isEditing = editingId === q.id
                const useTwoCol =
                  q.suggestedOptions.length >= 2 &&
                  q.suggestedOptions.every((o) => o.length <= 26)
                const draftVal = customDrafts[q.id] ?? q.customAnswer

                return (
                  <div key={q.id} className="w-full shrink-0 p-5 space-y-4">
                    {/* Card Top Meta Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 tabular-nums">
                          Q{idx + 1} / {count}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-black/[0.05] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300">
                          {q.category}
                        </span>

                        {/* Explicit & Clickable Single / Multi Mode Badge */}
                        <button
                          type="button"
                          onClick={() => handleToggleMode(q)}
                          title="点击切换单选 / 多选模式"
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                            mode === 'single'
                              ? 'border-black/[0.09] dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50'
                              : 'border-teal-500/30 bg-teal-50/70 dark:bg-teal-500/10 text-teal-700 dark:text-teal-300 hover:border-teal-500/60'
                          }`}
                        >
                          {mode === 'single' ? (
                            <CircleDot className="w-3 h-3" />
                          ) : (
                            <CheckSquare className="w-3 h-3" />
                          )}
                          <span>{mode === 'single' ? '单选' : '多选'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuestion(q.id, (cur) => ({
                              ...cur,
                              status:
                                cur.status === 'ask_client'
                                  ? cur.selectedOptions.length > 0 || cur.customAnswer.trim()
                                    ? 'answered'
                                    : 'pending'
                                  : 'ask_client'
                            }))
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                            q.status === 'ask_client'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : q.status === 'answered'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-black/[0.045] dark:bg-white/[0.08] text-zinc-500 hover:text-amber-700 dark:hover:text-amber-300'
                          }`}
                          title="点击切换「待向客户确认」标记"
                        >
                          {q.status === 'ask_client' ? (
                            <>
                              <Clock3 className="w-3 h-3" />
                              待向客户确认
                            </>
                          ) : q.status === 'answered' ? (
                            <>
                              <Check className="w-3 h-3" />
                              已对齐
                            </>
                          ) : (
                            '待回答'
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(isEditing ? null : q.id)
                            setNewOptionDraft('')
                          }}
                          title={isEditing ? '完成编辑' : '编辑问题与选项'}
                          className={`p-1 rounded-md transition-colors ${
                            isEditing
                              ? 'bg-[#225d4e] text-white'
                              : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === q.id) setEditingId(null)
                            onRemoveQuestion(q.id)
                          }}
                          title="删除此对齐项"
                          className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/[0.08] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Question Headline & Rationale (or Inline Editor) */}
                    {isEditing ? (
                      <div className="space-y-2.5 rounded-xl bg-zinc-50/90 dark:bg-white/[0.03] border border-black/[0.07] dark:border-white/[0.08] p-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <input
                            value={q.category}
                            onChange={(e) =>
                              onUpdateQuestion(q.id, (cur) => ({ ...cur, category: e.target.value }))
                            }
                            placeholder="分类标签"
                            className="px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#141518] text-[12px] outline-none focus:border-[#225d4e]"
                          />
                          <input
                            value={q.question}
                            onChange={(e) =>
                              onUpdateQuestion(q.id, (cur) => ({ ...cur, question: e.target.value }))
                            }
                            placeholder="输入明确的对齐问题…"
                            className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#141518] text-[13px] font-medium outline-none focus:border-[#225d4e]"
                          />
                        </div>
                        <input
                          value={q.rationale}
                          onChange={(e) =>
                            onUpdateQuestion(q.id, (cur) => ({ ...cur, rationale: e.target.value }))
                          }
                          placeholder="为什么重要（说明对策略或报价的影响）…"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#141518] text-[12px] outline-none focus:border-[#225d4e]"
                        />
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[11px] font-medium text-zinc-500">管理可选项</div>
                          <div className="flex flex-wrap gap-1.5">
                            {q.suggestedOptions.map((opt) => (
                              <span
                                key={opt}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#141518] border border-black/10 dark:border-white/10 text-[11.5px] text-zinc-700 dark:text-zinc-200"
                              >
                                {opt}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateQuestion(q.id, (cur) => ({
                                      ...cur,
                                      suggestedOptions: cur.suggestedOptions.filter((o) => o !== opt),
                                      selectedOptions: cur.selectedOptions.filter((o) => o !== opt)
                                    }))
                                  }
                                  className="text-zinc-400 hover:text-rose-500"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              value={newOptionDraft}
                              onChange={(e) => setNewOptionDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handleAddOption(q)
                                }
                              }}
                              placeholder="添加新选项后按 Enter…"
                              className="flex-1 px-2.5 py-1 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#141518] text-[12px] outline-none focus:border-[#225d4e]"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddOption(q)}
                              className="px-2.5 py-1 rounded-lg bg-[#225d4e] text-white text-[11.5px] font-medium hover:bg-[#1b4b3e]"
                            >
                              添加
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <h4 className="text-[15.5px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                          {q.question}
                        </h4>
                        {q.rationale && (
                          <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed flex items-start gap-1.5">
                            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-65" />
                            <span>{q.rationale}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* Radio / Checkbox Options Grid */}
                    <div className={`grid gap-2 ${useTwoCol ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                      {q.suggestedOptions.map((opt) => {
                        const selected = q.selectedOptions.includes(opt)
                        const isAskOpt = ASK_CLIENT_CUE.test(opt)
                        return (
                          <button
                            key={opt}
                            type="button"
                            role={mode === 'single' ? 'radio' : 'checkbox'}
                            aria-checked={selected}
                            onClick={() => handleToggleOption(q, opt)}
                            className={`group flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border text-left text-[12.5px] leading-relaxed transition-all ${
                              selected
                                ? isAskOpt
                                  ? 'border-amber-500/70 bg-amber-50/80 dark:bg-amber-500/12 text-amber-900 dark:text-amber-100 ring-1 ring-amber-500/20 font-medium'
                                  : 'border-[#225d4e] dark:border-emerald-500 bg-[#225d4e]/[0.06] dark:bg-emerald-500/12 text-zinc-900 dark:text-zinc-50 ring-1 ring-[#225d4e]/20 font-medium'
                                : 'border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/55 dark:bg-white/[0.025] text-zinc-700 dark:text-zinc-300 hover:border-[#225d4e]/45 hover:bg-white dark:hover:bg-white/[0.05]'
                            }`}
                          >
                            <span className="mt-0.5 shrink-0">
                              {mode === 'single' ? (
                                selected ? (
                                  <span
                                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                                      isAskOpt ? 'bg-amber-500' : 'bg-[#225d4e] dark:bg-emerald-500'
                                    }`}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                  </span>
                                ) : (
                                  <Circle className="w-4 h-4 text-zinc-300 dark:text-zinc-600 group-hover:text-[#225d4e]/60" />
                                )
                              ) : selected ? (
                                <span
                                  className={`w-4 h-4 rounded-[4px] flex items-center justify-center text-white ${
                                    isAskOpt ? 'bg-amber-500' : 'bg-[#225d4e] dark:bg-emerald-500'
                                  }`}
                                >
                                  <Check className="w-3 h-3 stroke-[2.75]" />
                                </span>
                              ) : (
                                <Square className="w-4 h-4 text-zinc-300 dark:text-zinc-600 group-hover:text-[#225d4e]/60" />
                              )}
                            </span>
                            <span className="flex-1">{opt}</span>
                          </button>
                        )
                      })}
                    </div>

                    {/* Supplemental Input */}
                    <input
                      value={draftVal}
                      onChange={(e) => handleCustomChange(q, e.target.value)}
                      onBlur={() => flushCustomImmediately(q)}
                      placeholder="补充你的判断、精确口径或客户口头说明（可选）…"
                      className="w-full px-3.5 py-2 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/60 dark:bg-[#141518] focus:bg-white dark:focus:bg-[#141518] text-[12.5px] text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-[#225d4e] transition-colors"
                    />
                  </div>
                )
              })}
            </div>

            {/* Card Deck Footer Navigation */}
            <div className="px-5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.07] bg-zinc-50/75 dark:bg-white/[0.02] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={goPrev}
                disabled={safeIndex === 0}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                上一题
              </button>

              <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                <span className="tabular-nums font-medium text-zinc-500 dark:text-zinc-300">
                  {safeIndex + 1} / {count}
                </span>
                <span className="hidden md:inline">· 支持左右滑动或 ← → 切换</span>
              </div>

              <div className="flex items-center gap-1.5">
                {safeIndex === count - 1 && targetPendingIndex >= 0 && targetPendingIndex !== safeIndex ? (
                  <button
                    type="button"
                    onClick={() => setActiveIndex(targetPendingIndex)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
                  >
                    去答 Q{targetPendingIndex + 1}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : safeIndex === count - 1 && handledCount === count ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    已全部处理
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={goNext}
                    disabled={safeIndex >= count - 1}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium transition-colors disabled:opacity-30 ${
                      currentQ?.status !== 'pending'
                        ? 'bg-[#225d4e] text-white hover:bg-[#1b4b3e]'
                        : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    下一题
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Compact 2-column Summary List Overview (click any item to jump to card) */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {questions.map((q, idx) => {
            const mode = resolveSelectionMode(q)
            const answerParts = [...q.selectedOptions, q.customAnswer.trim()].filter(Boolean)
            return (
              <div
                key={q.id}
                onClick={() => {
                  setActiveIndex(idx)
                  setViewMode('deck')
                }}
                className="group cursor-pointer rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] hover:border-[#225d4e]/50 p-3.5 space-y-2 transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-semibold text-[#225d4e] dark:text-emerald-300 tabular-nums">
                      Q{idx + 1}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-black/[0.045] dark:bg-white/[0.08] text-[10.5px] text-zinc-600 dark:text-zinc-300 truncate">
                      {q.category}
                    </span>
                    <span className="text-[10.5px] text-zinc-400">
                      {mode === 'single' ? '单选' : '多选'}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium shrink-0 ${
                      q.status === 'ask_client'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : q.status === 'answered'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-500'
                    }`}
                  >
                    {q.status === 'ask_client'
                      ? '待问客户'
                      : q.status === 'answered'
                        ? '已对齐'
                        : '待回答'}
                  </span>
                </div>

                <div className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100 leading-snug line-clamp-2 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 transition-colors">
                  {q.question}
                </div>

                {answerParts.length > 0 ? (
                  <div className="text-[11.5px] text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-white/[0.03] rounded-lg px-2.5 py-1.5 line-clamp-2">
                    {answerParts.join(' · ')}
                  </div>
                ) : (
                  <div className="text-[11.5px] text-zinc-400 italic">点击进入卡片选择或补充回答 →</div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
