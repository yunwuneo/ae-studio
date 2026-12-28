import React, { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock3,
  Cpu,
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
  type LiveActivityEntry
} from '../store/useWorkspaceStore'

interface MilestoneSpec {
  title: string
  detail: string
}

const CAPABILITY_META: Record<
  'brief_decode' | 'strategy_research' | 'execution_plan',
  {
    heading: string
    durationHint: string
    milestones: MilestoneSpec[]
  }
> = {
  brief_decode: {
    heading: '正在深度拆解 Brief 与对齐缺口',
    durationHint: '通常需要 20–60 秒；可随时最小化到后台，先去处理其他项目或客户',
    milestones: [
      { title: '加载项目上下文与客户大脑', detail: '读取品牌调性、红线约束与垂直场景规范' },
      { title: '拆解原始 Brief 与隐含诉求', detail: '提取商业目标、KPI、约束条件与信息缺口' },
      { title: '核对参数冲突与生成追问卡', detail: '比对预算/面积/日期差异并整理对齐选项' },
      { title: '校验结构并写入对齐工作台', detail: '完成结构化校验后自动进入追问对齐视图' }
    ]
  },
  strategy_research: {
    heading: '正在调研并生成多套策略创意提案',
    durationHint: '联网案例调研与多套提案生成通常需要 40–90 秒；可最小化至后台继续运行',
    milestones: [
      { title: '读取已对齐 Brief 与客户档案', detail: '同步场景预设、参考资产库与对齐结论' },
      { title: '规划 3 套差异化创意方向', detail: '设计空间分区、互动动线、传播钩子与排雷点' },
      { title: '匹配参考案例与提案 PPT 大纲', detail: '检索缓存视觉参考图并搭建逐页提案结构' },
      { title: '同步思维导图与策略工坊', detail: '校验结构并写入方向、导图、灵感板与 PPT' }
    ]
  },
  execution_plan: {
    heading: '正在拆解初始报价、物料与倒排框架',
    durationHint: '通常需要 25–60 秒；可最小化到后台运行，完成后自动提醒查看',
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

export const TaskProgressOverlay: React.FC = () => {
  const {
    platform,
    projects,
    clients,
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    liveActivityLog,
    liveThinkingBuffer,
    taskProgressMinimized,
    setTaskProgressMinimized,
    cancelActiveRun
  } = useWorkspaceStore()

  const [elapsedSec, setElapsedSec] = useState(0)
  const logEndRef = useRef<HTMLDivElement | null>(null)

  const shouldShow = Boolean(
    isAgentRunning &&
      activeRunMeta &&
      activeRunMeta.source === 'workspace' &&
      isFullScreenProgressCapability(activeRunMeta.capability) &&
      !taskProgressMinimized
  )

  useEffect(() => {
    if (!shouldShow || !activeRunMeta?.startedAt) return
    const startMs = Date.parse(activeRunMeta.startedAt) || Date.now()
    const sync = (): void => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)))
    }
    sync()
    const timer = setInterval(sync, 1000)
    return () => clearInterval(timer)
  }, [shouldShow, activeRunMeta?.startedAt])

  useEffect(() => {
    if (!shouldShow) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setTaskProgressMinimized(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [shouldShow, setTaskProgressMinimized])

  useEffect(() => {
    if (!shouldShow) return
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [shouldShow, liveActivityLog.length])

  if (!shouldShow || !activeRunMeta) return null

  const cap = activeRunMeta.capability as Extract<
    AICapability,
    'brief_decode' | 'strategy_research' | 'execution_plan'
  >
  const meta = CAPABILITY_META[cap]
  const project = activeRunMeta.projectId
    ? projects.find((p) => p.id === activeRunMeta.projectId) || null
    : null
  const client = project?.clientId ? clients.find((c) => c.id === project.clientId) || null : null

  const activeStepIdx = computeActiveMilestoneIndex(liveActivityLog, latestLiveStatus?.phase)
  const thinkingPreview = cleanThinkingExcerpt(liveThinkingBuffer)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.heading}
      className="fixed inset-0 z-50 flex flex-col bg-[#F7F7F5] dark:bg-[#111214] overflow-hidden"
    >
      {/* Top Native Drag Bar (preserves macOS traffic lights clearance) */}
      <header
        className={`h-11 shrink-0 pr-4 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3 app-drag ${
          platform === 'darwin' ? 'pl-[84px]' : 'pl-4'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 text-[12.5px] text-zinc-500 dark:text-zinc-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#225d4e] dark:text-emerald-400 shrink-0" />
          <span className="font-medium text-zinc-800 dark:text-zinc-100 truncate">
            {project?.name || activeRunMeta.title}
          </span>
          {client && <span className="truncate hidden sm:inline">· {client.name}</span>}
          {project && (
            <span className="shrink-0 hidden md:inline">
              · {EVENT_DOMAIN_PRESETS[project.eventType].shortLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0 app-no-drag">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            <Clock3 className="w-3.5 h-3.5 opacity-70" />
            <span>已耗时 {formatElapsed(elapsedSec)}</span>
          </span>
          <button
            type="button"
            onClick={() => setTaskProgressMinimized(true)}
            title="最小化到后台运行 (Esc)"
            className="h-7 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>后台运行</span>
          </button>
        </div>
      </header>

      {/* Centered Focused Progress Canvas (>= 40% Whitespace, Local Scroll Only) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-10 flex flex-col items-center justify-center">
        <div className="w-full max-w-[620px] space-y-7">
          {/* Heading & Honest Duration Hint */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-[12px] text-[#225d4e] dark:text-emerald-400 font-medium">
              <Cpu className="w-4 h-4 shrink-0" />
              <span>后台任务执行中</span>
            </div>
            <h1 className="text-[20px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              {meta.heading}
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              {meta.durationHint}
            </p>
          </div>

          {/* 4-Step Hairline Milestone Progress List */}
          <div className="border-t border-b border-black/[0.08] dark:border-white/[0.09] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {meta.milestones.map((step, idx) => {
              const isDone = idx < activeStepIdx
              const isCurrent = idx === activeStepIdx
              return (
                <div key={step.title} className="py-3 flex items-start gap-3">
                  <span className="mt-0.5 shrink-0">
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                    ) : isCurrent ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#225d4e] dark:text-emerald-400" />
                    ) : (
                      <span className="block w-4 h-4 rounded-full border border-black/[0.15] dark:border-white/[0.18]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div
                      className={`text-[13.5px] font-medium ${
                        isCurrent
                          ? 'text-zinc-900 dark:text-zinc-50'
                          : isDone
                            ? 'text-zinc-600 dark:text-zinc-300'
                            : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      {step.title}
                    </div>
                    <div className="text-[12px] text-zinc-400 dark:text-zinc-500 leading-relaxed">
                      {step.detail}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-400 shrink-0 pt-0.5">
                    0{idx + 1}
                  </span>
                </div>
              )
            })}
          </div>

          {/* Readable Live Activity Stream (Non-truncated, Locally Scrollable) */}
          <div className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#17181B] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 text-[12px]">
              <span className="font-medium text-zinc-700 dark:text-zinc-200">实时执行动态</span>
              <span className="text-[11.5px] text-zinc-400 tabular-nums">
                {liveActivityLog.length} 条记录
              </span>
            </div>

            <div className="max-h-[210px] overflow-y-auto px-4 py-3 space-y-2.5 selectable">
              {liveActivityLog.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start gap-2.5 text-[12.5px] leading-relaxed"
                >
                  <span className="mt-0.5 shrink-0">
                    {entry.done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400" />
                    ) : entry.phase === 'tool' ? (
                      <Wrench className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400" />
                    ) : (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#225d4e] dark:text-emerald-400" />
                    )}
                  </span>
                  <span
                    className={`flex-1 min-w-0 break-words ${
                      entry.done
                        ? 'text-zinc-500 dark:text-zinc-400'
                        : 'text-zinc-800 dark:text-zinc-100'
                    }`}
                  >
                    {entry.text}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">
                    {formatEntryTime(entry.timestamp)}
                  </span>
                </div>
              ))}

              {thinkingPreview && thinkingPreview.length > 40 && (
                <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.07] text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap break-words">
                  {thinkingPreview.slice(-360)}
                </div>
              )}
              <div ref={logEndRef} />
            </div>
          </div>

          {/* Footer Controls: Strictly 1 Solid Primary CTA (Minimize to Background) + Ghost Cancel */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => void cancelActiveRun()}
              className="h-9 px-3 rounded-lg text-[12.5px] text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>中止任务</span>
            </button>

            <button
              type="button"
              onClick={() => setTaskProgressMinimized(true)}
              className="h-9 px-4 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>最小化到后台运行</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
