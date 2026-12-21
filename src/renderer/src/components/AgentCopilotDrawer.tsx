import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Ban,
  Bot,
  CheckCircle2,
  Eraser,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
  Square,
  Wrench,
  X
} from 'lucide-react'
import type { AICapability, AIProviderKind, ProjectStage } from '@shared/types'
import { useWorkspaceStore } from '../store/useWorkspaceStore'

const PROVIDER_SHORT_LABEL: Record<AIProviderKind, string> = {
  'local-antigravity': 'Antigravity',
  'local-codex': 'Codex',
  'local-claude-code': 'Claude Code',
  'local-kimi-code': 'Kimi Code',
  'api-openai-compat': 'OpenAI API',
  'api-anthropic': 'Claude API',
  'api-gemini': 'Gemini API',
  'api-image': '生图 API',
  'builtin-demo': '内置引擎'
}

const STAGE_LABEL: Record<ProjectStage, string> = {
  brief: 'Brief 对齐',
  strategy: '策略工坊',
  execution: '报价物料'
}

function formatRunSummary(summary?: string): string {
  if (!summary) return '已完成更新并同步至当前画布。'
  return summary.replace(/[（(]引擎：[^）)]+[）)]/g, '').trim()
}

function formatTime(iso?: string): string {
  if (!iso) return ''
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  return dt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export const AgentCopilotDrawer: React.FC = () => {
  const {
    agentDrawerOpen,
    setAgentDrawerOpen,
    copilotDraftPrompt,
    clearCopilotDraftPrompt,
    projects,
    clients,
    activeProjectId,
    activeStage,
    selectedMindmapNodeId,
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    recentRuns,
    copilotClearedAt,
    clearCopilotView,
    runAgentTask,
    cancelActiveRun
  } = useWorkspaceStore()

  const [promptInput, setPromptInput] = useState('')
  const feedEndRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!agentDrawerOpen || !copilotDraftPrompt) return
    setPromptInput(copilotDraftPrompt)
    clearCopilotDraftPrompt()
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      const len = copilotDraftPrompt.length
      inputRef.current?.setSelectionRange(len, len)
    })
  }, [agentDrawerOpen, copilotDraftPrompt, clearCopilotDraftPrompt])

  const project = projects.find((p) => p.id === activeProjectId) || null
  const client = project ? clients.find((c) => c.id === project.clientId) : null
  const selectedNode = project?.mindmap.nodes.find((n) => n.id === selectedMindmapNodeId) || null

  const clearedTs = project ? copilotClearedAt[project.id] : undefined

  // Only render concise completed/failed run summaries (oldest -> newest), never raw JSON/thinking dumps
  const visibleRuns = useMemo(() => {
    if (!project) return []
    return recentRuns
      .filter((r) => {
        if (r.projectId !== project.id) return false
        if (r.status === 'running') return false
        if (clearedTs && r.startedAt <= clearedTs) return false
        return true
      })
      .slice(0, 10)
      .reverse()
  }, [project, recentRuns, clearedTs])

  const showLiveTurn = Boolean(
    isAgentRunning && activeRunMeta && project && activeRunMeta.projectId === project.id
  )

  useEffect(() => {
    if (!agentDrawerOpen) return
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [agentDrawerOpen, visibleRuns.length, showLiveTurn, latestLiveStatus?.phase])

  if (!agentDrawerOpen) return null

  const quickChips: Array<{
    label: string
    capability: AICapability
    instruction?: string
    expandChildren?: boolean
  }> =
    activeStage === 'brief'
      ? [
          { label: '重新拆解 Brief', capability: 'brief_decode' },
          {
            label: '补充场地/进撤场追问',
            capability: 'brief_decode',
            instruction: '保留已有拆解重点，重点补充场地供电、限高与进撤场限制相关的人机对齐追问'
          },
          {
            label: '核对预算与档期口径',
            capability: 'brief_decode',
            instruction: '重点核对原始文档与立项参数之间可能存在的预算、面积与档期口径差异'
          }
        ]
      : activeStage === 'execution'
        ? [
            { label: '重拆报价与物料', capability: 'execution_plan' },
            {
              label: '压低制作预算 15%',
              capability: 'execution_plan',
              instruction: '优先通过模块化复用与工艺替换，将整体制作预算下调约 15%'
            }
          ]
        : selectedNode
          ? [
              {
                label: '深化当前节点',
                capability: 'creative_refine',
                instruction: '补充更具体的视觉质感、工艺材质与现场体验细节'
              },
              {
                label: '节点降本 20%',
                capability: 'creative_refine',
                instruction: '在保证出片效果前提下，将本节点制作成本优化降低约 20%'
              },
              {
                label: '扩写子节点',
                capability: 'creative_refine',
                instruction: '拆解 2-3 个可直接落地的执行子节点',
                expandChildren: true
              }
            ]
          : [
              { label: '重新生成 3 套策略', capability: 'strategy_research' },
              {
                label: '整体降本 20%',
                capability: 'strategy_research',
                instruction:
                  '在保证拍照出片和品牌调性前提下，将整体制作结构优化降本约 20%，提高模块化复用率'
              },
              {
                label: '强化打卡出片点',
                capability: 'strategy_research',
                instruction: '进一步增强 3 套方案的首眼视觉记忆点与小红书自然打卡钩子'
              }
            ]

  const handleQuickAction = (chip: (typeof quickChips)[number]): void => {
    if (!project || isAgentRunning) return
    void runAgentTask({
      projectId: project.id,
      capability: chip.capability,
      instruction: chip.instruction,
      targetNodeId: selectedNode?.id,
      expandChildren: chip.expandChildren
    })
  }

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!project || !promptInput.trim() || isAgentRunning) return
    const text = promptInput.trim()
    setPromptInput('')

    const capability: AICapability =
      activeStage === 'brief'
        ? 'brief_decode'
        : activeStage === 'execution'
          ? 'execution_plan'
          : selectedNode
            ? 'creative_refine'
            : 'strategy_research'

    void runAgentTask({
      projectId: project.id,
      capability,
      instruction: text,
      targetNodeId: selectedNode?.id
    })
  }

  const livePhaseLabel =
    latestLiveStatus?.phase === 'tool'
      ? '检索 / 工具'
      : latestLiveStatus?.phase === 'thinking'
        ? '推演中'
        : latestLiveStatus?.phase === 'generating'
          ? '整理输出'
          : '执行中'

  return (
    <aside className="w-[312px] shrink-0 h-full flex flex-col border-l border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#18191D]">
      {/* Header */}
      <div className="h-11 shrink-0 px-3.5 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] app-drag">
        <div className="flex items-center gap-2 min-w-0">
          <Bot className="w-4 h-4 text-[#225d4e] dark:text-emerald-400 shrink-0" />
          <span className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100 truncate">
            Agent 协作者
          </span>
          {isAgentRunning && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[#225d4e]/12 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 shrink-0">
              <Loader2 className="w-2.5 h-2.5 animate-spin" />
              处理中
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5 app-no-drag shrink-0">
          {project && visibleRuns.length > 0 && (
            <button
              onClick={() => clearCopilotView(project.id)}
              className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              title="清空当前对话记录"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => setAgentDrawerOpen(false)}
            className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            title="收起协作者 (⌘I)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Compact Context Bar */}
      {project && (
        <div className="px-3.5 py-2 border-b border-black/[0.06] dark:border-white/[0.07] bg-zinc-50/70 dark:bg-white/[0.02] flex flex-wrap items-center gap-1.5 text-[11px]">
          {client && (
            <span className="px-2 py-0.5 rounded-md bg-[#225d4e]/10 text-[#225d4e] dark:text-emerald-300 font-medium truncate max-w-[140px]">
              {client.name}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-md bg-black/[0.045] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300">
            {STAGE_LABEL[activeStage]}
          </span>
          {selectedNode && activeStage === 'strategy' && (
            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 truncate max-w-full">
              节点：{selectedNode.title}
            </span>
          )}
        </div>
      )}

      {/* Clean Conversation Feed (Latest summaries only, zero raw JSON/thinking retention) */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3 selectable">
        {visibleRuns.length === 0 && !showLiveTurn ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 text-zinc-400">
            <div className="w-9 h-9 rounded-xl bg-[#225d4e]/[0.08] dark:bg-emerald-500/10 flex items-center justify-center mb-3">
              <MessageSquareText className="w-4.5 h-4.5 text-[#225d4e] dark:text-emerald-400" />
            </div>
            <div className="text-[12.5px] font-semibold text-zinc-700 dark:text-zinc-200 mb-1">
              随时下达微调指令
            </div>
            <p className="text-[11.5px] leading-relaxed text-zinc-400">
              针对当前{project ? `「${STAGE_LABEL[activeStage]}」` : '项目'}直接提问或要求局部改写。这里仅保留最新结果摘要，不保留冗长思考日志。
            </p>
          </div>
        ) : (
          <>
            {visibleRuns.map((run) => {
              const userPrompt = run.instruction || run.title
              const isOk = run.status === 'completed'
              const isCancelled = run.status === 'cancelled'
              return (
                <div key={run.id} className="space-y-1.5">
                  {/* User request bubble */}
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-[#225d4e]/[0.09] dark:bg-emerald-500/15 text-zinc-800 dark:text-zinc-100 px-3 py-1.5 text-[12px] leading-relaxed">
                      {userPrompt}
                    </div>
                  </div>

                  {/* Concise Agent result bubble */}
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-zinc-50/75 dark:bg-white/[0.03] px-3 py-2.5 space-y-1.5">
                    <div className="flex items-start gap-2 text-[12px] leading-relaxed">
                      {isOk ? (
                        <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : isCancelled ? (
                        <Ban className="w-3.5 h-3.5 mt-0.5 shrink-0 text-zinc-400" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-500" />
                      )}
                      <span
                        className={
                          isOk
                            ? 'text-zinc-700 dark:text-zinc-200'
                            : isCancelled
                              ? 'text-zinc-500 dark:text-zinc-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {isOk
                          ? formatRunSummary(run.summary)
                          : run.errorMessage || (isCancelled ? '已中止此次任务' : '执行未完成')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] text-zinc-400 pl-5.5">
                      <span>{PROVIDER_SHORT_LABEL[run.providerUsed] || run.providerUsed}</span>
                      <span className="tabular-nums">{formatTime(run.completedAt || run.startedAt)}</span>
                    </div>
                  </div>
                </div>
              )
            })}

            {/* Single Ephemeral Live Status Card (replaced in-place, never persisted) */}
            {showLiveTurn && activeRunMeta && (
              <div className="space-y-1.5">
                <div className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-[#225d4e]/[0.09] dark:bg-emerald-500/15 text-zinc-800 dark:text-zinc-100 px-3 py-1.5 text-[12px] leading-relaxed">
                    {activeRunMeta.instruction || activeRunMeta.title}
                  </div>
                </div>

                <div className="rounded-xl border border-[#225d4e]/25 bg-[#225d4e]/[0.04] dark:bg-emerald-500/10 px-3 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#225d4e] dark:text-emerald-300">
                      {latestLiveStatus?.phase === 'tool' ? (
                        <Wrench className="w-3 h-3 animate-pulse" />
                      ) : latestLiveStatus?.phase === 'generating' ? (
                        <Sparkles className="w-3 h-3 animate-pulse" />
                      ) : (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      {livePhaseLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => void cancelActiveRun()}
                      className="text-[10.5px] text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    >
                      中止
                    </button>
                  </div>
                  <p className="text-[11.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-2">
                    {latestLiveStatus?.text || '正在连接本地 Agent…'}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Stage-Aware Quick Prompts + Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-black/[0.06] dark:border-white/[0.07] bg-zinc-50/50 dark:bg-[#16171A] space-y-2"
      >
        {project && (
          <div className="flex flex-wrap gap-1">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isAgentRunning}
                onClick={() => handleQuickAction(chip)}
                className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-white dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.08] hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 text-zinc-600 dark:text-zinc-300 disabled:opacity-40 transition-colors"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-white/[0.04] px-2.5 py-2 focus-within:border-[#225d4e] dark:focus-within:border-emerald-500 transition-colors">
          <textarea
            ref={inputRef}
            rows={2}
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSubmit(e)
              }
            }}
            placeholder={
              activeStage === 'brief'
                ? '补充拆解要求或新增追问（Enter 发送）…'
                : selectedNode && activeStage === 'strategy'
                  ? `针对「${selectedNode.title}」下达微调指令…`
                  : '输入微调指令（Enter 发送）…'
            }
            className="flex-1 bg-transparent resize-none outline-none text-[12px] text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 leading-relaxed"
          />
          {isAgentRunning ? (
            <button
              type="button"
              onClick={() => void cancelActiveRun()}
              className="w-7 h-7 rounded-lg bg-rose-500/15 text-rose-600 hover:bg-rose-500/25 flex items-center justify-center shrink-0"
              title="中止任务"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!project || !promptInput.trim()}
              className="w-7 h-7 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-35 text-white flex items-center justify-center shrink-0 transition-colors"
              title="发送指令"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </form>
    </aside>
  )
}
