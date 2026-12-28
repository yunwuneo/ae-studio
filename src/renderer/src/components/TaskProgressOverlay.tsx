import React, { useEffect, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Loader2,
  Minimize2,
  Square,
  Wrench
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { AICapability } from '@shared/types'
import {
  isFullScreenProgressCapability,
  useWorkspaceStore,
  type ActiveRunMeta,
  type LiveActivityEntry
} from '../store/useWorkspaceStore'
import { useBecameTrue, useFocusTrap, useReducedMotion, useStickToBottom } from './ui/motion'
import { usePresence } from './ui/usePresence'

interface MilestoneSpec {
  title: string
  detail: string
}

type FullScreenCap = Extract<
  AICapability,
  'brief_decode' | 'strategy_research' | 'execution_plan'
>

const CAPABILITY_META: Record<
  FullScreenCap,
  {
    heading: string
    durationHint: string
    typicalSec: [number, number]
    milestones: MilestoneSpec[]
  }
> = {
  brief_decode: {
    heading: '正在深度拆解 Brief 与对齐缺口',
    durationHint: '通常 20–60 秒',
    typicalSec: [20, 60],
    milestones: [
      { title: '加载项目上下文与客户大脑', detail: '读取品牌调性、红线约束与垂直场景规范' },
      { title: '拆解原始 Brief 与隐含诉求', detail: '提取商业目标、KPI、约束条件与信息缺口' },
      { title: '核对参数冲突与生成追问卡', detail: '比对预算/面积/日期差异并整理对齐选项' },
      { title: '校验结构并写入对齐工作台', detail: '完成结构化校验后自动进入追问对齐视图' }
    ]
  },
  strategy_research: {
    heading: '正在调研并生成多套策略创意提案',
    durationHint: '通常 40–90 秒',
    typicalSec: [40, 90],
    milestones: [
      { title: '读取已对齐 Brief 与客户档案', detail: '同步场景预设、参考资产库与对齐结论' },
      { title: '规划 3 套差异化创意方向', detail: '设计空间分区、互动动线、传播钩子与排雷点' },
      { title: '匹配参考案例与提案 PPT 大纲', detail: '检索缓存视觉参考图并搭建逐页提案结构' },
      { title: '同步思维导图与策略工坊', detail: '校验结构并写入方向、导图、灵感板与 PPT' }
    ]
  },
  execution_plan: {
    heading: '正在拆解初始报价、物料与倒排框架',
    durationHint: '通常 25–60 秒',
    typicalSec: [25, 60],
    milestones: [
      { title: '读取主推策略与已采纳导图节点', detail: '锚定场地面积、预算红线与目标开展日期' },
      { title: '拆解空间点位与制作物料清单', detail: '估算尺寸、材质工艺、复用属性与打样周期' },
      { title: '核算分项报价与倒排里程碑', detail: '对照预算红线测算区间并生成关键执行节点' },
      { title: '写入报价与物料执行台账', detail: '校验结构化数据并同步至落地执行视图' }
    ]
  }
}

function computeActiveMilestoneIndex(
  entries: LiveActivityEntry[],
  phase?: 'status' | 'tool' | 'thinking' | 'generating'
): number {
  if (phase === 'generating') return 2
  const hasTool = entries.some((e) => e.phase === 'tool')
  const hasThinking = entries.some((e) => e.phase === 'thinking')
  if (hasTool) return 2
  if (hasThinking || entries.length >= 3) return 1
  return 0
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatEntryTime(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  return dt.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })
}

function cleanThinkingExcerpt(buffer: string): string {
  return buffer
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/```[\s\S]*$/g, ' ')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

interface Snapshot {
  meta: ActiveRunMeta
  entries: LiveActivityEntry[]
  thinking: string
  elapsedSec: number
  lastStepIdx: number
}

interface MilestoneRowProps {
  step: MilestoneSpec
  index: number
  isDone: boolean
  isCurrent: boolean
}

const MilestoneRow: React.FC<MilestoneRowProps> = ({ step, index, isDone, isCurrent }) => {
  const becameDone = useBecameTrue(isDone)

  return (
    <div className="relative flex items-start gap-3.5 py-2.5">
      <span className="relative z-10 mt-[1px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[var(--ae-bg)]">
        {isDone ? (
          <span
            className={`grid h-[18px] w-[18px] place-items-center rounded-full bg-[var(--ae-meter-fill)] ${
              becameDone ? 'ae-check-pop' : ''
            }`}
          >
            <Check className="h-3 w-3 stroke-[3] text-white dark:text-[#111214]" />
          </span>
        ) : isCurrent ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin text-[var(--ae-meter-fill)]" />
        ) : (
          <span className="block h-[18px] w-[18px] rounded-full border-[1.5px] border-[var(--ae-meter-track-hover)] bg-[var(--ae-bg)]" />
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div
          className={`text-[13.5px] font-medium transition-colors duration-200 ${
            isCurrent
              ? 'text-zinc-900 dark:text-zinc-50'
              : isDone
                ? 'text-zinc-700 dark:text-zinc-200'
                : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          {step.title}
        </div>
        <div className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          {step.detail}
        </div>
      </div>
      <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0 pt-0.5">
        0{index + 1}
      </span>
    </div>
  )
}

export const TaskProgressOverlay: React.FC = () => {
  const {
    platform,
    projects,
    clients,
    recentRuns,
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    liveActivityLog,
    liveThinkingBuffer,
    taskProgressMinimized,
    setTaskProgressMinimized,
    cancelActiveRun
  } = useWorkspaceStore()

  const reducedMotion = useReducedMotion()
  const [elapsedState, setElapsedState] = useState<{ startedAt: string | null; sec: number }>({
    startedAt: null,
    sec: 0
  })
  const [completing, setCompleting] = useState(false)
  const [completedStepCount, setCompletedStepCount] = useState(0)

  const snapshotRef = useRef<Snapshot | null>(null)
  const prevRunningRef = useRef(false)
  const cancelledByUserRef = useRef(false)
  const exitingCompletedRef = useRef(false)
  const maxPctRef = useRef<{ startedAt: string | null; value: number }>({
    startedAt: null,
    value: 0
  })
  const completeTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([])
  const logScrollRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  const clearCompleteTimers = (): void => {
    completeTimersRef.current.forEach((t) => clearTimeout(t))
    completeTimersRef.current = []
  }

  const isRunningOverlay = Boolean(
    isAgentRunning &&
      activeRunMeta &&
      activeRunMeta.source === 'workspace' &&
      isFullScreenProgressCapability(activeRunMeta.capability) &&
      !taskProgressMinimized
  )

  const liveElapsedSec =
    isRunningOverlay && activeRunMeta?.startedAt
      ? elapsedState.startedAt === activeRunMeta.startedAt
        ? elapsedState.sec
        : Math.max(
            0,
            Math.floor((Date.now() - (Date.parse(activeRunMeta.startedAt) || Date.now())) / 1000)
          )
      : elapsedState.sec

  const computedActiveStepIdx = computeActiveMilestoneIndex(
    liveActivityLog,
    latestLiveStatus?.phase
  )

  // Keep latest live snapshot while actively running
  if (isRunningOverlay && activeRunMeta) {
    snapshotRef.current = {
      meta: activeRunMeta,
      entries: liveActivityLog,
      thinking: liveThinkingBuffer,
      elapsedSec: liveElapsedSec,
      lastStepIdx: computedActiveStepIdx
    }
  }

  useEffect(() => {
    return () => clearCompleteTimers()
  }, [])

  // Reset cancellation guard & monotonic progress floor whenever a new task starts
  useEffect(() => {
    if (activeRunMeta?.startedAt) {
      cancelledByUserRef.current = false
      if (maxPctRef.current.startedAt !== activeRunMeta.startedAt) {
        maxPctRef.current = { startedAt: activeRunMeta.startedAt, value: 0 }
      }
    }
  }, [activeRunMeta?.startedAt])

  // Detect running -> completed transition for graceful check-off sequence
  useEffect(() => {
    const wasRunning = prevRunningRef.current
    prevRunningRef.current = isRunningOverlay

    if (isRunningOverlay) {
      clearCompleteTimers()
      exitingCompletedRef.current = false
      setCompleting(false)
      setCompletedStepCount(0)
      return
    }

    if (wasRunning && !isAgentRunning && !taskProgressMinimized && snapshotRef.current) {
      if (cancelledByUserRef.current) {
        clearCompleteTimers()
        setCompleting(false)
        return
      }
      const snap = snapshotRef.current
      const snapStartMs = Date.parse(snap.meta.startedAt) || 0
      const latestMatch = recentRuns.find(
        (r) =>
          r.projectId === snap.meta.projectId &&
          r.capability === snap.meta.capability &&
          (r.startedAt === snap.meta.startedAt ||
            (snapStartMs > 0 && (Date.parse(r.startedAt) || 0) >= snapStartMs))
      )
      const finishedOk = latestMatch?.status === 'completed'

      if (finishedOk && !reducedMotion) {
        exitingCompletedRef.current = true
        setCompleting(true)
        const startCount = Math.max(1, snap.lastStepIdx)
        setCompletedStepCount(startCount)

        const total = CAPABILITY_META[snap.meta.capability as FullScreenCap].milestones.length
        for (let s = startCount + 1; s <= total; s++) {
          const delay = (s - startCount) * 70
          const t = setTimeout(() => setCompletedStepCount(s), delay)
          completeTimersRef.current.push(t)
        }
        const totalWait = (total - startCount) * 70 + 520
        const doneTimer = setTimeout(() => {
          setCompleting(false)
        }, totalWait)
        completeTimersRef.current.push(doneTimer)
      } else {
        setCompleting(false)
      }
    } else if (taskProgressMinimized) {
      clearCompleteTimers()
      setCompleting(false)
    }
  }, [isRunningOverlay, isAgentRunning, taskProgressMinimized, recentRuns, reducedMotion])

  const open = isRunningOverlay || completing
  const { mounted, visible } = usePresence(open, 220)

  useEffect(() => {
    if (!mounted) {
      exitingCompletedRef.current = false
    }
  }, [mounted])

  useFocusTrap(dialogRef, open)

  useEffect(() => {
    if (!isRunningOverlay || !activeRunMeta?.startedAt) return
    const runStartedAt = activeRunMeta.startedAt
    const startMs = Date.parse(runStartedAt) || Date.now()
    const sync = (): void => {
      setElapsedState({
        startedAt: runStartedAt,
        sec: Math.max(0, Math.floor((Date.now() - startMs) / 1000))
      })
    }
    sync()
    const timer = setInterval(sync, 1000)
    return () => clearInterval(timer)
  }, [isRunningOverlay, activeRunMeta?.startedAt])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.isComposing || e.defaultPrevented) return
      if (
        document.querySelector('[data-library-overlay]') ||
        document.querySelector('[data-overflow-menu]') ||
        document.querySelector('[data-model-switcher]')
      ) {
        return
      }
      const dialogEl = dialogRef.current
      if (dialogEl) {
        const overlays = Array.from(document.querySelectorAll('[data-modal-overlay]'))
        if (overlays.length > 0 && overlays[overlays.length - 1] !== dialogEl) return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        clearCompleteTimers()
        setCompleting(false)
        setTaskProgressMinimized(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, setTaskProgressMinimized])

  const displayMeta = isRunningOverlay ? activeRunMeta : snapshotRef.current?.meta ?? null
  const displayEntries = isRunningOverlay ? liveActivityLog : snapshotRef.current?.entries ?? []
  const displayThinking = isRunningOverlay ? liveThinkingBuffer : snapshotRef.current?.thinking ?? ''
  const displayElapsed = isRunningOverlay ? liveElapsedSec : snapshotRef.current?.elapsedSec ?? 0

  useStickToBottom(logScrollRef, [displayEntries.length, mounted], 64)

  if (!mounted || !displayMeta) return null

  const displayCompleted = completing || (!isRunningOverlay && exitingCompletedRef.current)
  const cap = displayMeta.capability as FullScreenCap
  const meta = CAPABILITY_META[cap]
  const milestoneCount = Math.max(1, meta.milestones.length)
  const project = displayMeta.projectId
    ? projects.find((p) => p.id === displayMeta.projectId) || null
    : null
  const client = project?.clientId ? clients.find((c) => c.id === project.clientId) || null : null

  const activeStepIdx = displayCompleted
    ? completedStepCount
    : computeActiveMilestoneIndex(displayEntries, latestLiveStatus?.phase)
  const thinkingPreview = cleanThinkingExcerpt(displayThinking)

  // Honest monotonic progress groove (exponential time curve + milestone floor)
  const [typicalMin, typicalMax] = meta.typicalSec
  const tau = Math.max(1, typicalMax / 1.6)
  const curve = (sec: number): number => 92 * (1 - Math.exp(-Math.max(0, sec) / tau))
  const bandLeftPct = curve(typicalMin)
  const bandWidthPct = Math.max(0, curve(typicalMax) - bandLeftPct)
  if (maxPctRef.current.startedAt !== displayMeta.startedAt) {
    maxPctRef.current = { startedAt: displayMeta.startedAt, value: 0 }
  }
  const timePct = curve(displayElapsed)
  const stepPct = (activeStepIdx / milestoneCount) * 92
  const rawPct = displayCompleted ? 100 : Math.max(timePct, stepPct)
  const pct = Math.max(maxPctRef.current.value, rawPct)
  maxPctRef.current.value = pct
  const isOvertime = !displayCompleted && displayElapsed > typicalMax

  // Continuous 2px milestone rail progress fill
  const railFillPct = displayCompleted
    ? Math.min(100, (completedStepCount / milestoneCount) * 100)
    : Math.min(100, ((activeStepIdx + 0.35) / milestoneCount) * 100)

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      data-modal-overlay
      role="dialog"
      aria-modal="true"
      aria-label={displayCompleted ? '已完成' : meta.heading}
      style={{
        transition: 'opacity 200ms ease'
      }}
      className={`fixed inset-0 z-50 flex flex-col bg-[#F7F7F5] dark:bg-[#111214] overflow-hidden ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Top Native Drag Bar (preserves macOS traffic lights clearance, zero duplicate buttons) */}
      <header
        className={`h-11 shrink-0 pr-4 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3 app-drag ${
          platform === 'darwin' ? 'pl-[84px]' : 'pl-4'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 text-[12.5px] text-zinc-500 dark:text-zinc-400">
          {/* Static pine dot — single continuous spinner lives solely on the active milestone */}
          <span className="w-2 h-2 rounded-full shrink-0 transition-colors duration-200 bg-[var(--ae-meter-fill)]" />
          <span className="font-medium text-zinc-800 dark:text-zinc-100 truncate">
            {project?.name || displayMeta.title}
          </span>
          {client && <span className="truncate hidden sm:inline">· {client.name}</span>}
          {project && (
            <span className="shrink-0 hidden md:inline">
              · {EVENT_DOMAIN_PRESETS[project.eventType].shortLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0 app-no-drag">
          {!displayCompleted && (
            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 hidden sm:inline">
              ESC 后台运行
            </span>
          )}
        </div>
      </header>

      {/* Centered Focused Progress Canvas (>= 40% Whitespace, Local Scroll Only) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-10 flex flex-col items-center justify-center">
        <div
          style={{
            transition: 'transform 220ms var(--ease-out-expo), opacity 200ms ease'
          }}
          className={`w-full max-w-[620px] space-y-7 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
          }`}
        >
          {/* Heading & Typical Duration Ruler */}
          <div className="space-y-3">
            {displayCompleted && (
              <div className="flex items-center gap-2 text-[12px] text-[#225d4e] dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0 ae-check-pop" />
                <span>任务已完成</span>
              </div>
            )}

            <h1 className="text-[20px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              {displayCompleted ? '已完成' : meta.heading}
            </h1>

            {/* Precision Progress Groove */}
            <div className="pt-0.5">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pct)}
                aria-valuetext={`${meta.durationHint}，已耗时 ${formatElapsed(displayElapsed)}`}
                className="relative h-1.5 w-full rounded-full bg-[var(--ae-meter-track)] overflow-hidden"
                style={{ boxShadow: 'var(--ae-meter-groove-inset)' }}
              >
                {/* Typical Range Sunken Band */}
                <div
                  aria-hidden="true"
                  style={{
                    left: `${bandLeftPct}%`,
                    width: `${bandWidthPct}%`
                  }}
                  className="absolute inset-y-0 bg-black/[0.05] dark:bg-white/[0.06]"
                />
                {/* Monotonic Solid Fill */}
                <div
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{
                    width: `${pct}%`,
                    background: isOvertime ? 'var(--ae-meter-warn)' : 'var(--ae-meter-fill)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)',
                    transition: reducedMotion
                      ? 'none'
                      : displayCompleted
                        ? 'width 420ms var(--ease-out-expo), background-color 240ms ease'
                        : 'width 1000ms linear, background-color 240ms ease'
                  }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                {displayCompleted ? (
                  <span className="text-zinc-500 dark:text-zinc-400">已写入工作台</span>
                ) : (
                  <span className="font-mono text-zinc-500 dark:text-zinc-400">
                    已耗时 {formatElapsed(displayElapsed)}
                  </span>
                )}
                {!displayCompleted &&
                  (isOvertime ? (
                    <span className="text-amber-700 dark:text-amber-300">
                      比通常稍久，仍在进行
                    </span>
                  ) : (
                    <span className="text-zinc-500 dark:text-zinc-400">{meta.durationHint}</span>
                  ))}
              </div>
            </div>
          </div>

          {/* 4-Step Milestone Track with Continuous 2px Vertical Rail */}
          <div className="relative py-1">
            {/* Background Continuous 2px Rail (aligned to 18px node center at 9px) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[8px] top-6 bottom-6 w-[2px] rounded-full bg-[var(--ae-meter-track)]"
            >
              <div
                style={{
                  height: `${railFillPct}%`,
                  transition: reducedMotion ? 'none' : 'height 420ms var(--ease-move)'
                }}
                className="w-full rounded-full bg-[var(--ae-meter-fill)]"
              />
            </div>

            {meta.milestones.map((step, idx) => {
              const isDone = displayCompleted ? idx < completedStepCount : idx < activeStepIdx
              const isCurrent = !displayCompleted && idx === activeStepIdx
              return (
                <MilestoneRow
                  key={step.title}
                  step={step}
                  index={idx}
                  isDone={isDone}
                  isCurrent={isCurrent}
                />
              )
            })}
          </div>

          {/* Hairline-Separated Live Activity Stream (Zero Boxy Card, Smart Stick-to-Bottom) */}
          <div className="border-t border-b border-black/[0.08] dark:border-white/[0.09] py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-medium text-zinc-700 dark:text-zinc-200">实时执行动态</span>
              <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                {displayEntries.length} 条记录
              </span>
            </div>

            <div
              ref={logScrollRef}
              className="max-h-[196px] overflow-y-auto space-y-2 pr-1 selectable"
            >
              {displayEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="ae-enter flex items-start gap-2.5 text-[12.5px] leading-relaxed"
                >
                  <span className="mt-[3px] shrink-0 flex h-3.5 w-3.5 items-center justify-center">
                    {entry.done || displayCompleted ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400" />
                    ) : entry.phase === 'tool' ? (
                      <Wrench className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400" />
                    ) : (
                      /* Static hollow pine ring — zero extra spinners */
                      <span className="block w-2.5 h-2.5 rounded-full border-[1.5px] border-[#225d4e] dark:border-emerald-400" />
                    )}
                  </span>
                  <span
                    className={`flex-1 min-w-0 break-words ${
                      entry.done || displayCompleted
                        ? 'text-zinc-500 dark:text-zinc-400'
                        : 'text-zinc-800 dark:text-zinc-100'
                    }`}
                  >
                    {entry.text}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                    {formatEntryTime(entry.timestamp)}
                  </span>
                </div>
              ))}

              {thinkingPreview && thinkingPreview.length > 40 && !displayCompleted && (
                <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.07] text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap break-words">
                  {thinkingPreview.slice(-360)}
                </div>
              )}
            </div>
          </div>

          {/* Footer Controls: Strictly 1 Solid Primary CTA + Ghost Cancel */}
          {!displayCompleted && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  cancelledByUserRef.current = true
                  void cancelActiveRun()
                }}
                className="ae-press h-9 px-3 rounded-lg text-[12.5px] text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>中止任务</span>
              </button>

              <button
                type="button"
                data-autofocus
                onClick={() => setTaskProgressMinimized(true)}
                className="ae-btn-primary h-9 px-4 rounded-lg text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>后台运行</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
