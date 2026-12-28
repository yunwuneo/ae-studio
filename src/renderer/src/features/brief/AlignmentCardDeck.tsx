import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Check,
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
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { useReducedMotion } from '../../components/ui/motion'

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
  const reducedMotion = useReducedMotion()
  const [viewMode, setViewMode] = useState<'deck' | 'list'>('deck')
  const [activeIndex, setActiveIndex] = useState(0)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newOptionDraft, setNewOptionDraft] = useState('')
  const [customDrafts, setCustomDrafts] = useState<Record<string, string>>({})
  const [hoveredTickIndex, setHoveredTickIndex] = useState<number | null>(null)
  const [viewportHeight, setViewportHeight] = useState<number | null>(null)

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const lastWheelNavRef = useRef<number>(0)
  const flushTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const slideRefs = useRef<Array<HTMLDivElement | null>>([])
  const segRefs = useRef<Array<HTMLButtonElement | null>>([])
  const listItemRefs = useRef<Array<HTMLDivElement | null>>([])

  const clearAutoAdvance = useCallback((): void => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current)
      autoAdvanceTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!focusQuestionId) return
    const idx = questions.findIndex((q) => q.id === focusQuestionId)
    if (idx >= 0) {
      clearAutoAdvance()
      setViewMode('deck')
      setActiveIndex(idx)
      onConsumeFocusQuestion?.()
    }
  }, [focusQuestionId, questions, onConsumeFocusQuestion, clearAutoAdvance])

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
      clearAutoAdvance()
    }
  }, [clearAutoAdvance])

  // Dynamically measure active question card height so short cards don't leave blank space
  useLayoutEffect(() => {
    if (viewMode !== 'deck' || count === 0) {
      setViewportHeight(null)
      return
    }
    const activeEl = slideRefs.current[safeIndex]
    if (!activeEl) return

    const updateHeight = (): void => {
      const nextH = Math.ceil(activeEl.getBoundingClientRect().height)
      if (nextH > 0) {
        setViewportHeight((prev) => (prev === nextH ? prev : nextH))
      }
    }

    updateHeight()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(updateHeight)
    ro.observe(activeEl)
    return () => ro.disconnect()
  }, [viewMode, safeIndex, count, editingId, questions])

  const answeredCount = questions.filter((q) => q.status === 'answered').length
  const askClientCount = questions.filter((q) => q.status === 'ask_client').length
  const handledCount = answeredCount + askClientCount
  const progressPct = count > 0 ? Math.round((handledCount / count) * 100) : 0

  const goToIndex = useCallback(
    (idx: number): void => {
      clearAutoAdvance()
      setActiveIndex(Math.max(0, Math.min(count - 1, idx)))
    },
    [clearAutoAdvance, count]
  )

  const goPrev = useCallback((): void => {
    clearAutoAdvance()
    setActiveIndex((i) => Math.max(0, i - 1))
  }, [clearAutoAdvance])

  const goNext = useCallback((): void => {
    clearAutoAdvance()
    setActiveIndex((i) => Math.min(count - 1, i + 1))
  }, [clearAutoAdvance, count])

  const nextPendingIndex = questions.findIndex((q, idx) => idx > safeIndex && q.status === 'pending')
  const firstPendingIndex = questions.findIndex((q) => q.status === 'pending')
  const targetPendingIndex = nextPendingIndex >= 0 ? nextPendingIndex : firstPendingIndex

  const handleToggleOption = (q: AlignmentQuestion, opt: string): void => {
    const mode = resolveSelectionMode(q)
    const customVal = customDrafts[q.id] ?? q.customAnswer
    const wasSelected = q.selectedOptions.includes(opt)

    clearAutoAdvance()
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

    // Auto-advance after ✓ animation finishes on single-select questions
    const activeEl = document.activeElement
    const isTypingCustom =
      activeEl instanceof HTMLElement &&
      (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')

    if (
      mode === 'single' &&
      !wasSelected &&
      !reducedMotion &&
      editingId !== q.id &&
      !isTypingCustom &&
      count > 1
    ) {
      const curIdx = questions.findIndex((item) => item.id === q.id)
      const nextUnansweredAfter = questions.findIndex(
        (item, idx) => idx > curIdx && item.id !== q.id && item.status === 'pending'
      )
      const nextUnansweredAny = questions.findIndex(
        (item) => item.id !== q.id && item.status === 'pending'
      )
      const fallbackNext = curIdx >= 0 && curIdx < count - 1 ? curIdx + 1 : -1
      const destination =
        nextUnansweredAfter >= 0
          ? nextUnansweredAfter
          : nextUnansweredAny >= 0
            ? nextUnansweredAny
            : fallbackNext

      if (destination >= 0 && destination !== curIdx) {
        autoAdvanceTimerRef.current = setTimeout(() => {
          autoAdvanceTimerRef.current = null
          setActiveIndex(destination)
        }, 380)
      }
    }
  }

  const handleToggleMode = (q: AlignmentQuestion): void => {
    clearAutoAdvance()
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
    clearAutoAdvance()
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
    clearAutoAdvance()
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
    if (viewMode !== 'deck' || count === 0) return
    const targetEl = e.target as HTMLElement | null
    const tag = targetEl?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    if (editingId) return

    if (e.key === 'ArrowLeft' && count > 1) {
      e.preventDefault()
      goPrev()
      return
    }
    if (e.key === 'ArrowRight' && count > 1) {
      e.preventDefault()
      goNext()
      return
    }

    // Number keys 1-9 quickly select/toggle option on current card
    if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[1-9]$/.test(e.key) && currentQ) {
      const optIdx = Number(e.key) - 1
      const opt = currentQ.suggestedOptions[optIdx]
      if (opt !== undefined) {
        e.preventDefault()
        handleToggleOption(currentQ, opt)
      }
      return
    }

    // Enter advances to next question when focus isn't on an interactive control
    if (
      e.key === 'Enter' &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      tag !== 'BUTTON' &&
      tag !== 'A' &&
      count > 1
    ) {
      e.preventDefault()
      if (safeIndex < count - 1) {
        goNext()
      } else if (targetPendingIndex >= 0 && targetPendingIndex !== safeIndex) {
        goToIndex(targetPendingIndex)
      }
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

  const previewTickIdx = hoveredTickIndex !== null ? hoveredTickIndex : safeIndex
  const previewTickQ = questions[previewTickIdx]
  const segGap = count > 24 ? 2 : 3
  const pad2 = (n: number): string => String(n).padStart(2, '0')

  const getStatusMeta = (
    status: AlignmentQuestion['status']
  ): { label: string; dotClass: string; textClass: string } => {
    if (status === 'answered') {
      return {
        label: '已对齐',
        dotClass: 'bg-[var(--ae-meter-fill)]',
        textClass: 'text-[#225d4e] dark:text-[#5cb89e]'
      }
    }
    if (status === 'ask_client') {
      return {
        label: '待问客户',
        dotClass: 'bg-[var(--ae-meter-warn)]',
        textClass: 'text-amber-700 dark:text-amber-300'
      }
    }
    return {
      label: '待回答',
      dotClass: 'bg-[var(--ae-meter-track)]',
      textClass: 'text-zinc-500 dark:text-zinc-400'
    }
  }

  const handleSegmentKeyDown = (e: React.KeyboardEvent, idx: number): void => {
    if (count === 0) return
    let targetIdx: number | null = null
    if (e.key === 'ArrowLeft') {
      targetIdx = Math.max(0, idx - 1)
    } else if (e.key === 'ArrowRight') {
      targetIdx = Math.min(count - 1, idx + 1)
    } else if (e.key === 'Home') {
      targetIdx = 0
    } else if (e.key === 'End') {
      targetIdx = count - 1
    }
    if (targetIdx === null) return
    e.preventDefault()
    e.stopPropagation()
    goToIndex(targetIdx)
    segRefs.current[targetIdx]?.focus()
    if (viewMode === 'list') {
      listItemRefs.current[targetIdx]?.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'nearest'
      })
    }
  }

  const previewStatus = previewTickQ ? getStatusMeta(previewTickQ.status) : null

  return (
    <section
      tabIndex={0}
      onKeyDown={handleDeckKeyDown}
      className="outline-none space-y-3"
      aria-label="人机对齐清单"
    >
      {/* Compact Header + Segmented Equal-Width Rail */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-[13px]">
              对齐进度 {handledCount}/{count}
            </span>
            {count > 0 && progressPct === 100 && (
              <span className="ae-chip-in inline-flex items-center gap-1 text-[11.5px] text-[#225d4e] dark:text-[#5cb89e] font-medium">
                <Check className="w-3 h-3 ae-check-pop" />
                全部已对齐
              </span>
            )}
            {askClientCount > 0 && (
              <span className="text-amber-700 dark:text-amber-300">{askClientCount} 待问客户</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {count > 0 && (
              <SegmentedControl
                size="xs"
                ariaLabel="对齐问题视图"
                value={viewMode}
                onChange={(nextMode) => {
                  clearAutoAdvance()
                  setViewMode(nextMode)
                }}
                options={[
                  { value: 'deck', label: '逐题', icon: <SquareStack className="w-3 h-3" /> },
                  { value: 'list', label: '总览', icon: <LayoutList className="w-3 h-3" /> }
                ]}
              />
            )}

            <button
              type="button"
              onClick={handleAdd}
              className="ae-press h-7 px-2 rounded-md text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              新增
            </button>
          </div>
        </div>

        {count > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <div className="w-[52px] shrink-0 font-mono text-[11.5px] tabular-nums whitespace-nowrap leading-none">
                <span className="text-zinc-900 dark:text-zinc-100 font-medium">
                  {pad2(safeIndex + 1)}
                </span>
                <span className="text-zinc-400 dark:text-zinc-500"> / {pad2(count)}</span>
              </div>

              <div
                className="relative flex-1 min-w-0 flex items-center"
                style={{ gap: `${segGap}px` }}
                role="tablist"
                aria-label="对齐题目"
              >
                {questions.map((q, idx) => {
                  const isActive = idx === safeIndex
                  const isAnswered = q.status === 'answered'
                  const isAsk = q.status === 'ask_client'
                  const statusText = isAnswered ? '已对齐' : isAsk ? '待问客户' : '待回答'
                  const tooltip = `Q${idx + 1} · ${q.question}（${statusText}）`

                  return (
                    <button
                      key={q.id}
                      ref={(el) => {
                        segRefs.current[idx] = el
                      }}
                      type="button"
                      role="tab"
                      tabIndex={isActive ? 0 : -1}
                      aria-selected={isActive}
                      aria-label={tooltip}
                      title={tooltip}
                      onClick={() => {
                        goToIndex(idx)
                        if (viewMode === 'list') {
                          listItemRefs.current[idx]?.scrollIntoView({
                            behavior: reducedMotion ? 'auto' : 'smooth',
                            block: 'nearest'
                          })
                        }
                      }}
                      onKeyDown={(e) => handleSegmentKeyDown(e, idx)}
                      onMouseEnter={() => setHoveredTickIndex(idx)}
                      onMouseLeave={() => setHoveredTickIndex(null)}
                      onFocus={() => setHoveredTickIndex(idx)}
                      onBlur={() => setHoveredTickIndex(null)}
                      className="group/seg flex-1 min-w-[6px] h-5 flex items-center outline-none focus-visible:!outline-none"
                    >
                      <span
                        className={`block h-1 w-full rounded-full transition-[background-color,opacity] duration-[180ms] group-focus-visible/seg:ring-2 group-focus-visible/seg:ring-[#225d4e]/35 dark:group-focus-visible/seg:ring-[#5cb89e]/40 group-focus-visible/seg:ring-offset-2 group-focus-visible/seg:ring-offset-[var(--ae-bg)] ${
                          isAnswered
                            ? 'bg-[var(--ae-meter-fill)] group-hover/seg:opacity-80'
                            : isAsk
                              ? 'bg-[var(--ae-meter-warn)] group-hover/seg:opacity-80'
                              : isActive && viewMode === 'deck'
                                ? 'bg-zinc-400 dark:bg-zinc-500'
                                : 'bg-[var(--ae-meter-track)] group-hover/seg:bg-[var(--ae-meter-track-hover)]'
                        }`}
                      />
                    </button>
                  )
                })}

                {/* Sliding capsule indicator (zero segment width change) */}
                {viewMode === 'deck' && (
                  <span
                    aria-hidden="true"
                    style={{
                      width: `calc((100% - ${(count - 1) * segGap}px) / ${count} + 6px)`,
                      left: `calc(${safeIndex} * ((100% - ${(count - 1) * segGap}px) / ${count} + ${segGap}px) - 3px)`,
                      transition: reducedMotion ? 'none' : 'left 300ms var(--ease-move)'
                    }}
                    className="absolute top-1/2 -translate-y-1/2 h-[10px] rounded-full pointer-events-none border-[1.5px] border-zinc-800/70 dark:border-zinc-100/70"
                  />
                )}
              </div>
            </div>

            {viewMode === 'deck' && previewTickQ && previewStatus && (
              <div className="h-4 flex items-center justify-between gap-3 text-[11.5px]">
                <div className="min-w-0 flex items-center gap-1.5">
                  <span className="font-mono tabular-nums text-zinc-400 dark:text-zinc-500 shrink-0">
                    Q{previewTickIdx + 1}
                  </span>
                  <span className="truncate text-zinc-600 dark:text-zinc-300">
                    {previewTickQ.question}
                  </span>
                </div>
                <span className={`inline-flex items-center gap-1.5 shrink-0 font-medium ${previewStatus.textClass}`}>
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${previewStatus.dotClass}`} />
                  {previewStatus.label}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {count === 0 ? (
        <div className="py-12 text-center text-[12.5px] text-zinc-500 dark:text-zinc-400 border-t border-black/[0.07] dark:border-white/[0.08]">
          暂无对齐问题
        </div>
      ) : viewMode === 'deck' ? (
        <div className="space-y-3">
          {/* Flat Hairline Question Surface */}
          <div
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onWheel={handleWheel}
            className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#17181B] overflow-hidden"
          >
            {/* Dynamic Height Viewport */}
            <div
              style={{
                height: viewportHeight !== null ? `${viewportHeight}px` : undefined,
                transition: 'height 240ms var(--ease-move)'
              }}
              className="overflow-hidden"
            >
              <div
                className="flex will-change-transform items-start"
                style={{
                  transform: `translate3d(-${safeIndex * 100}%, 0, 0)`,
                  transition: 'transform 300ms var(--ease-move)'
                }}
              >
                {questions.map((q, idx) => {
                  const isCurrent = idx === safeIndex
                  const mode = resolveSelectionMode(q)
                  const isEditing = editingId === q.id
                  const useTwoCol =
                    q.suggestedOptions.length >= 2 &&
                    q.suggestedOptions.every((o) => o.length <= 26)
                  const draftVal = customDrafts[q.id] ?? q.customAnswer

                  return (
                    <div
                      key={q.id}
                      ref={(el) => {
                        slideRefs.current[idx] = el
                      }}
                      inert={!isCurrent}
                      aria-hidden={!isCurrent}
                      className="w-full shrink-0 p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                          <span className="font-mono tabular-nums font-medium text-[#225d4e] dark:text-emerald-300">
                            Q{idx + 1}/{count}
                          </span>
                          <span>· {q.category}</span>
                          {(q.targetField ||
                            (q.optionPatches && Object.keys(q.optionPatches).length > 0)) && (
                            <span className="text-[#225d4e] dark:text-emerald-300">
                              · 同步项目参数
                            </span>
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
                              className="ae-press ae-btn-secondary h-7 px-2.5 rounded-md border border-black/[0.12] dark:border-white/[0.14] bg-white dark:bg-[#141518] hover:border-[#225d4e]/50 text-zinc-800 dark:text-zinc-100 text-[11.5px] font-medium"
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
                                  onSelect: () => {
                                    clearAutoAdvance()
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
                                    clearAutoAdvance()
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
                                  onSelect: () => {
                                    clearAutoAdvance()
                                    onRemoveQuestion(q.id)
                                  }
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
                                onUpdateQuestion(q.id, (cur) => ({
                                  ...cur,
                                  category: e.target.value
                                }))
                              }
                              placeholder="分类"
                              className="px-2.5 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[12px] outline-none focus:border-[#225d4e]"
                            />
                            <input
                              value={q.question}
                              onChange={(e) =>
                                onUpdateQuestion(q.id, (cur) => ({
                                  ...cur,
                                  question: e.target.value
                                }))
                              }
                              placeholder="问题内容"
                              className="sm:col-span-3 px-2.5 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[13px] font-medium outline-none focus:border-[#225d4e]"
                            />
                          </div>
                          <input
                            value={q.rationale}
                            onChange={(e) =>
                              onUpdateQuestion(q.id, (cur) => ({
                                ...cur,
                                rationale: e.target.value
                              }))
                            }
                            placeholder="说明影响…"
                            className="w-full px-2.5 py-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[12px] outline-none focus:border-[#225d4e]"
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
                                  aria-label={`删除选项 ${opt}`}
                                  className="text-zinc-500 dark:text-zinc-400 hover:text-rose-500"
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
                              className="flex-1 px-2.5 py-1 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[12px] outline-none focus:border-[#225d4e]"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddOption(q)}
                              className="ae-press ae-btn-secondary px-2.5 py-1 rounded-md border border-black/[0.1] dark:border-white/[0.12] text-[12px]"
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

                      <div
                        className={`grid gap-2 ${useTwoCol ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
                      >
                        {q.suggestedOptions.map((opt, optIdx) => {
                          const selected = q.selectedOptions.includes(opt)
                          const isAskOpt = ASK_CLIENT_CUE.test(opt)
                          return (
                            <button
                              key={opt}
                              type="button"
                              role={mode === 'single' ? 'radio' : 'checkbox'}
                              aria-checked={selected}
                              onClick={() => handleToggleOption(q, opt)}
                              className={`ae-press flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border text-left text-[12.5px] leading-relaxed ${
                                selected
                                  ? isAskOpt
                                    ? 'border-amber-500/60 bg-amber-50/75 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200 font-medium'
                                    : 'border-[#225d4e] dark:border-emerald-500 bg-[#225d4e]/[0.065] dark:bg-emerald-500/12 text-zinc-900 dark:text-zinc-50 font-medium'
                                  : 'border-black/[0.08] dark:border-white/[0.09] text-zinc-700 dark:text-zinc-300 hover:border-black/[0.2] dark:hover:border-white/[0.2] hover:bg-black/[0.015] dark:hover:bg-white/[0.025]'
                              }`}
                            >
                              <span className="mt-0.5 shrink-0">
                                {mode === 'single' ? (
                                  selected ? (
                                    <span
                                      className={`ae-check-pop w-4 h-4 rounded-full flex items-center justify-center ${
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
                                    className={`ae-check-pop w-4 h-4 rounded flex items-center justify-center text-white ${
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
                              {optIdx < 9 && (
                                <span
                                  aria-hidden="true"
                                  className="text-[10.5px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500 mt-0.5 shrink-0"
                                >
                                  {optIdx + 1}
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>

                      <input
                        value={draftVal}
                        onFocus={clearAutoAdvance}
                        onChange={(e) => handleCustomChange(q, e.target.value)}
                        onBlur={() => flushCustomImmediately(q)}
                        placeholder="补充精确口径或口头说明（可选）…"
                        className="w-full px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/70 dark:bg-[#141518] focus:bg-white dark:focus:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
                      />
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Minimal Footer Navigation */}
            <div className="px-5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between text-[12px]">
              <button
                type="button"
                onClick={goPrev}
                disabled={safeIndex === 0}
                className="ae-press group inline-flex items-center gap-1 px-2 py-1 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30"
              >
                <ChevronLeft className="w-3.5 h-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
                上一题
              </button>

              <span className="tabular-nums text-[11.5px] text-zinc-500 dark:text-zinc-400">
                {safeIndex + 1} / {count}
              </span>

              {safeIndex === count - 1 &&
              targetPendingIndex >= 0 &&
              targetPendingIndex !== safeIndex ? (
                <button
                  type="button"
                  onClick={() => goToIndex(targetPendingIndex)}
                  className="ae-press group inline-flex items-center gap-1 px-2 py-1 rounded-md text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 tabular-nums"
                >
                  去答 Q{targetPendingIndex + 1}
                  <ChevronRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={goNext}
                  disabled={safeIndex >= count - 1}
                  className={`ae-press group inline-flex items-center gap-1 px-2.5 py-1 rounded-md disabled:opacity-30 ${
                    currentQ?.status !== 'pending'
                      ? 'bg-[#225d4e]/[0.09] dark:bg-emerald-500/15 text-[#225d4e] dark:text-emerald-300 font-medium hover:bg-[#225d4e]/[0.15] dark:hover:bg-emerald-500/22'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  下一题
                  <ChevronRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Hairline Overview List (3 fields per row, keyboard accessible) */
        <div className="ae-enter border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          {questions.map((q, idx) => {
            const answerParts = [...q.selectedOptions, q.customAnswer.trim()].filter(Boolean)
            return (
              <div
                key={q.id}
                ref={(el) => {
                  listItemRefs.current[idx] = el
                }}
                role="button"
                tabIndex={0}
                onClick={() => {
                  goToIndex(idx)
                  setViewMode('deck')
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    goToIndex(idx)
                    setViewMode('deck')
                  }
                }}
                className="ae-row group py-3 pl-2.5 pr-1.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span className="text-[11.5px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                    Q{idx + 1}
                  </span>
                  <span className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate">
                    {q.question}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0 text-[12px]">
                  {answerParts.length > 0 && (
                    <span className="text-zinc-500 dark:text-zinc-400 truncate max-w-[200px] hidden sm:inline">
                      {answerParts.join(' · ')}
                    </span>
                  )}
                  <span
                    className={
                      q.status === 'ask_client'
                        ? 'text-amber-600 dark:text-amber-400'
                        : q.status === 'answered'
                          ? 'text-[#225d4e] dark:text-emerald-300'
                          : 'text-zinc-500 dark:text-zinc-400'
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
