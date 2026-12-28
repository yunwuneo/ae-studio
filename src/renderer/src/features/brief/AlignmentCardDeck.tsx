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
  LayoutList,
  Pencil,
  Plus,
  Square,
  SquareStack,
  Trash2,
  X
} from 'lucide-react'
import type { AlignmentQuestion, AlignmentSelectionMode } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'

interface AlignmentCardDeckProps {
  questions: AlignmentQuestion[]
  focusQuestionId?: string | null
  onConsumeFocusQuestion?: () => void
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
  if (q.selectedOptions.length > 1) return 'multiple'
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
    (selectedOptions.length > 0 &&
      selectedOptions.every((o) => ASK_CLIENT_CUE.test(o)) &&
      !hasCustom)
  ) {
    return 'ask_client'
  }
  return 'answered'
}

export const AlignmentCardDeck: React.FC<AlignmentCardDeckProps> = ({
  questions,
  focusQuestionId,
  onConsumeFocusQuestion,
  onUpdateQuestion,
  onAddQuestion,
  onRemoveQuestion
}) => {
  const [viewMode, setViewMode] = useState<'deck' | 'list'>('deck')
  const [activeIndex, setActiveIndex] = useState(0)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newOptionDraft, setNewOptionDraft] = useState('')
  const [customDrafts, setCustomDrafts] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!focusQuestionId) return
    const idx = questions.findIndex((q) => q.id === focusQuestionId)
    if (idx >= 0) {
      setViewMode('deck')
      setActiveIndex(idx)
      onConsumeFocusQuestion?.()
    }
  }, [focusQuestionId, questions, onConsumeFocusQuestion])

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const lastWheelNavRef = useRef<number>(0)
  const flushTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  const count = questions.length
  const safeIndex = count === 0 ? 0 : Math.min(activeIndex, count - 1)
  const currentQ = questions[safeIndex]

  useEffect(() => {
    if (activeIndex >= count && count > 0) setActiveIndex(count - 1)
  }, [activeIndex, count])

  useEffect(() => {
    setCustomDrafts((prev) => {
      const next: Record<string, string> = {}
      for (const q of questions) {
        next[q.id] =
          prev[q.id] !== undefined && flushTimersRef.current[q.id] ? prev[q.id] : q.customAnswer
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

  const goPrev = (): void => setActiveIndex((i) => Math.max(0, i - 1))
  const goNext = (): void => setActiveIndex((i) => Math.min(count - 1, i + 1))

  const nextPendingIndex = questions.findIndex((q, idx) => idx > safeIndex && q.status === 'pending')
  const firstPendingIndex = questions.findIndex((q) => q.status === 'pending')
  const targetPendingIndex = nextPendingIndex >= 0 ? nextPendingIndex : firstPendingIndex

  const handleToggleOption = (q: AlignmentQuestion, opt: string): void => {
    const mode = resolveSelectionMode(q)
    const customVal = customDrafts[q.id] ?? q.customAnswer
    onUpdateQuestion(q.id, (cur) => {
      const exists = cur.selectedOptions.includes(opt)
      const nextSel =
        mode === 'single'
          ? exists
            ? []
            : [opt]
          : exists
            ? cur.selectedOptions.filter((o) => o !== opt)
            : [...cur.selectedOptions, opt]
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
    if (flushTimersRef.current[q.id]) clearTimeout(flushTimersRef.current[q.id])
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
      aria-label="人机对齐清单"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-[13px]">
            对齐进度 {handledCount}/{count}
          </span>
          {askClientCount > 0 && (
            <span className="text-amber-600 dark:text-amber-400">{askClientCount} 待问客户</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {count > 0 && (
            <div className="inline-flex items-center p-0.5 rounded-md bg-black/[0.045] dark:bg-white/[0.06] text-[11.5px]">
              <button
                type="button"
                onClick={() => setViewMode('deck')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
                  viewMode === 'deck'
                    ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <SquareStack className="w-3 h-3" />
                逐题
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400'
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
            className="h-7 px-2 rounded-md text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            新增
          </button>
        </div>
      </div>

      {count === 0 ? (
        <div className="py-12 text-center text-[12.5px] text-zinc-400 border-t border-black/[0.07] dark:border-white/[0.08]">
          暂无对齐问题
        </div>
      ) : viewMode === 'deck' ? (
        <div className="space-y-3">
          {/* Hairline Stepper Strip */}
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] tabular-nums transition-colors shrink-0 border ${
                    isActive
                      ? 'border-[#225d4e] bg-[#225d4e]/[0.08] text-[#225d4e] dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300 font-medium'
                      : isAnswered
                        ? 'border-black/[0.07] dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300'
                        : isAsk
                          ? 'border-amber-500/35 text-amber-700 dark:text-amber-300'
                          : 'border-black/[0.07] dark:border-white/[0.08] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                  }`}
                >
                  {isAnswered ? (
                    <CheckCircle2 className="w-3 h-3 text-[#225d4e] dark:text-emerald-400" />
                  ) : isAsk ? (
                    <Clock3 className="w-3 h-3 text-amber-500" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-600" />
                  )}
                  <span>Q{idx + 1}</span>
                </button>
              )
            })}
          </div>

          {/* Flat Hairline Question Surface */}
          <div
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onWheel={handleWheel}
            className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#17181B] overflow-hidden"
          >
            <div
              className="flex transition-transform duration-200 ease-out will-change-transform items-start"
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
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono tabular-nums font-medium text-[#225d4e] dark:text-emerald-300">
                          Q{idx + 1}/{count}
                        </span>
                        <span>· {q.category}</span>
                        {(q.targetField || (q.optionPatches && Object.keys(q.optionPatches).length > 0)) && (
                          <span className="text-[#225d4e] dark:text-emerald-300">· 同步项目参数</span>
                        )}
                        {q.status === 'ask_client' && (
                          <span className="text-amber-600 dark:text-amber-400">· 待问客户</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-7 px-2.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11.5px] font-medium"
                          >
                            完成
                          </button>
                        ) : (
                          <OverflowMenu
                            label="问题操作"
                            items={[
                              {
                                id: 'ask-client',
                                label: q.status === 'ask_client' ? '取消待问客户' : '标为待问客户',
                                icon: <Clock3 className="w-3.5 h-3.5" />,
                                onSelect: () =>
                                  onUpdateQuestion(q.id, (cur) => ({
                                    ...cur,
                                    status:
                                      cur.status === 'ask_client'
                                        ? cur.selectedOptions.length > 0 || cur.customAnswer.trim()
                                          ? 'answered'
                                          : 'pending'
                                        : 'ask_client'
                                  }))
                              },
                              {
                                id: 'mode',
                                label: mode === 'single' ? '切换为多选' : '切换为单选',
                                icon:
                                  mode === 'single' ? (
                                    <CheckSquare className="w-3.5 h-3.5" />
                                  ) : (
                                    <CircleDot className="w-3.5 h-3.5" />
                                  ),
                                onSelect: () => handleToggleMode(q)
                              },
                              {
                                id: 'edit',
                                label: '编辑问题与选项',
                                icon: <Pencil className="w-3.5 h-3.5" />,
                                onSelect: () => {
                                  setEditingId(q.id)
                                  setNewOptionDraft('')
                                }
                              },
                              {
                                id: 'delete',
                                label: '删除此项',
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                danger: true,
                                dividerBefore: true,
                                onSelect: () => onRemoveQuestion(q.id)
                              }
                            ]}
                          />
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2.5 p-3.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-[#141518]">
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <input
                            value={q.category}
                            onChange={(e) =>
                              onUpdateQuestion(q.id, (cur) => ({ ...cur, category: e.target.value }))
                            }
                            placeholder="分类"
                            className="px-2.5 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[12px] outline-none"
                          />
                          <input
                            value={q.question}
                            onChange={(e) =>
                              onUpdateQuestion(q.id, (cur) => ({ ...cur, question: e.target.value }))
                            }
                            placeholder="问题内容"
                            className="sm:col-span-3 px-2.5 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[13px] font-medium outline-none"
                          />
                        </div>
                        <input
                          value={q.rationale}
                          onChange={(e) =>
                            onUpdateQuestion(q.id, (cur) => ({ ...cur, rationale: e.target.value }))
                          }
                          placeholder="说明影响…"
                          className="w-full px-2.5 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[12px] outline-none"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {q.suggestedOptions.map((opt) => (
                            <span
                              key={opt}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[11.5px]"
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
                            placeholder="添加新选项…"
                            className="flex-1 px-2.5 py-1 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[12px] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddOption(q)}
                            className="px-2.5 py-1 rounded-md border border-black/[0.1] dark:border-white/[0.12] text-[12px]"
                          >
                            添加
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <h4 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                          {q.question}
                        </h4>
                        {q.rationale && (
                          <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            {q.rationale}
                          </p>
                        )}
                      </div>
                    )}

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
                            className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border text-left text-[12.5px] leading-relaxed transition-colors ${
                              selected
                                ? isAskOpt
                                  ? 'border-amber-500/60 bg-amber-50/70 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200 font-medium'
                                  : 'border-[#225d4e] dark:border-emerald-500 bg-[#225d4e]/[0.06] dark:bg-emerald-500/12 text-zinc-900 dark:text-zinc-50 font-medium'
                                : 'border-black/[0.08] dark:border-white/[0.09] text-zinc-700 dark:text-zinc-300 hover:border-black/[0.2] dark:hover:border-white/[0.2]'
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
                                  <Circle className="w-4 h-4 text-zinc-300 dark:text-zinc-600" />
                                )
                              ) : selected ? (
                                <span
                                  className={`w-4 h-4 rounded flex items-center justify-center text-white ${
                                    isAskOpt ? 'bg-amber-500' : 'bg-[#225d4e] dark:bg-emerald-500'
                                  }`}
                                >
                                  <Check className="w-3 h-3 stroke-[2.75]" />
                                </span>
                              ) : (
                                <Square className="w-4 h-4 text-zinc-300 dark:text-zinc-600" />
                              )}
                            </span>
                            <span className="flex-1">{opt}</span>
                          </button>
                        )
                      })}
                    </div>

                    <input
                      value={draftVal}
                      onChange={(e) => handleCustomChange(q, e.target.value)}
                      onBlur={() => flushCustomImmediately(q)}
                      placeholder="补充精确口径或口头说明（可选）…"
                      className="w-full px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/70 dark:bg-[#141518] focus:bg-white dark:focus:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
                    />
                  </div>
                )
              })}
            </div>

            {/* Minimal Footer Navigation */}
            <div className="px-5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between text-[12px]">
              <button
                type="button"
                onClick={goPrev}
                disabled={safeIndex === 0}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                上一题
              </button>

              <span className="tabular-nums text-[11.5px] text-zinc-400">
                {safeIndex + 1} / {count}
              </span>

              {safeIndex === count - 1 &&
              targetPendingIndex >= 0 &&
              targetPendingIndex !== safeIndex ? (
                <button
                  type="button"
                  onClick={() => setActiveIndex(targetPendingIndex)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 tabular-nums"
                >
                  去答 Q{targetPendingIndex + 1}
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={goNext}
                  disabled={safeIndex >= count - 1}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md disabled:opacity-30 ${
                    currentQ?.status !== 'pending'
                      ? 'text-[#225d4e] dark:text-emerald-300 font-medium hover:bg-[#225d4e]/10'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  下一题
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Hairline Overview List (3 fields per row) */
        <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          {questions.map((q, idx) => {
            const answerParts = [...q.selectedOptions, q.customAnswer.trim()].filter(Boolean)
            return (
              <div
                key={q.id}
                onClick={() => {
                  setActiveIndex(idx)
                  setViewMode('deck')
                }}
                className="group py-3 px-1 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span className="text-[11.5px] font-mono tabular-nums text-zinc-400 shrink-0">
                    Q{idx + 1}
                  </span>
                  <span className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate">
                    {q.question}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0 text-[12px]">
                  {answerParts.length > 0 && (
                    <span className="text-zinc-400 truncate max-w-[200px] hidden sm:inline">
                      {answerParts.join(' · ')}
                    </span>
                  )}
                  <span
                    className={
                      q.status === 'ask_client'
                        ? 'text-amber-600 dark:text-amber-400'
                        : q.status === 'answered'
                          ? 'text-[#225d4e] dark:text-emerald-300'
                          : 'text-zinc-400'
                    }
                  >
                    {q.status === 'ask_client'
                      ? '待问客户'
                      : q.status === 'answered'
                        ? '已对齐'
                        : '待回答'}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
