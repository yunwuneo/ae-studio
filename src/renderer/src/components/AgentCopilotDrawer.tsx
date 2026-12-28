import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUp,
  Ban,
  Bot,
  CheckCircle2,
  Eraser,
  Loader2,
  Maximize2,
  Square,
  Wrench,
  X
} from 'lucide-react'
import type { AICapability, AIProviderKind, ProjectStage } from '@shared/types'
import { useWorkspaceStore } from '../store/useWorkspaceStore'
import { MarkdownProse } from './ui/MarkdownProse'
import { ModelSwitcher } from './ui/ModelSwitcher'

const PROVIDER_SHORT_LABEL: Record<AIProviderKind, string> = {
  'local-antigravity': 'Antigravity',
  'local-codex': 'Codex',
  'local-claude-code': 'Claude Code',
  'local-kimi-code': 'Kimi Code',
  'api-openai-compat': 'OpenAI API',
  'api-anthropic': 'Claude API',
  'api-gemini': 'Gemini API',
  'api-image': '生图 API',
  'builtin-demo': '离线推演'
}

const STAGE_LABEL: Record<ProjectStage, string> = {
  brief: 'Brief 对齐',
  strategy: '策略工坊',
  execution: '报价物料'
}

function formatRunSummary(summary?: string): string {
  if (!summary) return '已同步更新至当前画布。'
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
    navSection,
    projects,
    clients,
    activeProjectId,
    activeStage,
    selectedMindmapNodeId,
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    liveChatStreamText,
    recentRuns,
    copilotClearedAt,
    clearCopilotView,
    openAgentWithProject,
    runAgentTask,
    sendCopilotChat,
    cancelActiveRun
  } = useWorkspaceStore()

  const [promptInput, setPromptInput] = useState('')
  const [mode, setMode] = useState<'chat' | 'mutate'>('chat')
  const feedEndRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!agentDrawerOpen || !copilotDraftPrompt) return
    setPromptInput(copilotDraftPrompt)
    setMode('mutate')
    clearCopilotDraftPrompt()
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      const len = copilotDraftPrompt.length
      inputRef.current?.setSelectionRange(len, len)
    })
  }, [agentDrawerOpen, copilotDraftPrompt, clearCopilotDraftPrompt])

  const project =
    navSection === 'project-workspace'
      ? projects.find((p) => p.id === activeProjectId) || null
      : null
  const client = project ? clients.find((c) => c.id === project.clientId) : null
  const selectedNode = project?.mindmap.nodes.find((n) => n.id === selectedMindmapNodeId) || null
  const scopeId = project?.id || '__global__'
  const clearedTs = copilotClearedAt[scopeId]

  const visibleRuns = useMemo(() => {
    return recentRuns
      .filter((r) => {
        if (r.projectId !== scopeId) return false
        if (r.status === 'running') return false
        if (clearedTs && r.startedAt <= clearedTs) return false
        return true
      })
      .slice(0, 10)
      .reverse()
  }, [scopeId, recentRuns, clearedTs])

  const showLiveTurn = Boolean(
    isAgentRunning &&
      activeRunMeta &&
      activeRunMeta.source === 'workspace' &&
      (activeRunMeta.projectId || '__global__') === scopeId
  )

  useEffect(() => {
    if (!agentDrawerOpen) return
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [agentDrawerOpen, visibleRuns.length, showLiveTurn, liveChatStreamText])

  if (!agentDrawerOpen) return null

  const quickChips: Array<{
    label: string
    capability: AICapability
    instruction?: string
    expandChildren?: boolean
  }> =
    activeStage === 'brief'
      ? [
          { label: '重拆 Brief', capability: 'brief_decode' },
          {
            label: '补充场地追问',
            capability: 'brief_decode',
            instruction: '保留已有重点，补充场地供电、限高与进撤场限制相关对齐追问'
          }
        ]
      : activeStage === 'execution'
        ? [
            { label: '重拆报价', capability: 'execution_plan' },
            {
              label: '压低预算 15%',
              capability: 'execution_plan',
              instruction: '通过模块化复用与工艺替换，将整体制作预算下调约 15%'
            }
          ]
        : selectedNode
          ? [
              {
                label: '深化节点',
                capability: 'creative_refine',
                instruction: '补充更具体的材质工艺与现场体验细节'
              },
              {
                label: '降本 20%',
                capability: 'creative_refine',
                instruction: '在保证出片前提下，将本节点制作成本降低约 20%'
              },
              {
                label: '扩写子节点',
                capability: 'creative_refine',
                instruction: '拆解 2-3 个可落地执行子节点',
                expandChildren: true
              }
            ]
          : [
              { label: '重出 3 套策略', capability: 'strategy_research' },
              {
                label: '强化打卡点',
                capability: 'strategy_research',
                instruction: '增强 3 套方案的首眼视觉记忆点与小红书自然打卡钩子'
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
    if (!promptInput.trim() || isAgentRunning) return
    const text = promptInput.trim()
    setPromptInput('')

    if (mode === 'chat' || !project) {
      void sendCopilotChat(project?.id ?? null, text)
      return
    }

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

  return (
    <aside className="w-[312px] shrink-0 h-full flex flex-col border-l border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#17181B]">
      {/* Fixed Header */}
      <div className="h-11 shrink-0 px-3.5 flex items-center justify-between border-b border-black/[0.07] dark:border-white/[0.08] app-drag">
        <div className="flex items-center gap-2 min-w-0">
          <Bot className="w-4 h-4 text-[#225d4e] dark:text-emerald-400 shrink-0" />
          <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            AI 协作者
          </span>
        </div>
        <div className="flex items-center gap-0.5 app-no-drag shrink-0">
          {project && (
            <button
              type="button"
              onClick={() => openAgentWithProject(project.id)}
              title="在全屏 Agent 中继续"
              className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          {visibleRuns.length > 0 && (
            <button
              type="button"
              onClick={() => clearCopilotView(scopeId)}
              title="清空记录"
              className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setAgentDrawerOpen(false)}
            title="收起 (⌘I)"
            className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Hairline Context Strip */}
      {project && (
        <div className="px-3.5 py-2 shrink-0 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 overflow-x-auto">
          {client && <span className="truncate max-w-[110px]">{client.name}</span>}
          {client && <span className="opacity-40">·</span>}
          <span className="shrink-0">{STAGE_LABEL[activeStage]}</span>
          {selectedNode && activeStage === 'strategy' && (
            <>
              <span className="opacity-40">·</span>
              <span className="text-[#225d4e] dark:text-emerald-300 truncate">
                {selectedNode.title}
              </span>
            </>
          )}
        </div>
      )}

      {/* Local Scroll Conversation Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-4 selectable">
        {visibleRuns.length === 0 && !showLiveTurn ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 text-zinc-400">
            <Bot className="w-5 h-5 mb-2 opacity-40" />
            <div className="text-[12px] text-zinc-500 dark:text-zinc-400">
              {project
                ? `围绕「${STAGE_LABEL[activeStage]}」对话或直接修改数据`
                : '直接让 Agent 新建客户/项目或查询全局数据'}
            </div>
          </div>
        ) : (
          <>
            {visibleRuns.map((run) => {
              const userPrompt = run.instruction || run.title
              const isOk = run.status === 'completed'
              const isCancelled = run.status === 'cancelled'
              const isChat = run.capability === 'agent_chat'
              return (
                <div key={run.id} className="space-y-2">
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-lg bg-black/[0.055] dark:bg-white/[0.08] text-zinc-900 dark:text-zinc-100 px-3 py-1.5 text-[12px] leading-relaxed">
                      {userPrompt}
                    </div>
                  </div>

                  <div className="border-l-2 border-black/[0.08] dark:border-white/[0.1] pl-3 space-y-1.5">
                    {run.toolCalls && run.toolCalls.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {run.toolCalls.map((tc) => (
                          <span
                            key={tc.id}
                            title={tc.summary}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-black/[0.07] dark:border-white/[0.09] text-[10.5px] text-zinc-500 dark:text-zinc-400"
                          >
                            {tc.status === 'success' ? (
                              <CheckCircle2 className="w-2.5 h-2.5 text-[#225d4e] dark:text-emerald-400 shrink-0" />
                            ) : (
                              <AlertCircle className="w-2.5 h-2.5 text-rose-500 shrink-0" />
                            )}
                            <span className="truncate max-w-[180px]">{tc.label}</span>
                          </span>
                        ))}
                      </div>
                    )}
                    {isOk ? (
                      isChat ? (
                        <MarkdownProse content={run.summary || ''} className="!text-[12px]" />
                      ) : (
                        <div className="flex items-start gap-1.5 text-[12px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                          <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#225d4e] dark:text-emerald-400" />
                          <span>{formatRunSummary(run.summary)}</span>
                        </div>
                      )
                    ) : (
                      <div className="flex items-start gap-1.5 text-[12px] leading-relaxed">
                        {isCancelled ? (
                          <Ban className="w-3.5 h-3.5 mt-0.5 shrink-0 text-zinc-400" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-500" />
                        )}
                        <span className={isCancelled ? 'text-zinc-400' : 'text-rose-500'}>
                          {run.errorMessage || (isCancelled ? '已中止' : '执行失败')}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[10.5px] text-zinc-400 tabular-nums">
                      <span>{PROVIDER_SHORT_LABEL[run.providerUsed] || run.providerUsed}</span>
                      <span>{formatTime(run.completedAt || run.startedAt)}</span>
                    </div>
                  </div>
                </div>
              )
            })}

            {showLiveTurn && activeRunMeta && (
              <div className="space-y-2">
                <div className="flex justify-end">
                  <div className="max-w-[88%] rounded-lg bg-black/[0.055] dark:bg-white/[0.08] text-zinc-900 dark:text-zinc-100 px-3 py-1.5 text-[12px]">
                    {activeRunMeta.instruction || activeRunMeta.title}
                  </div>
                </div>
                <div className="border-l-2 border-[#225d4e]/50 pl-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-zinc-500">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      {latestLiveStatus?.phase === 'tool' ? (
                        <Wrench className="w-3 h-3 text-[#225d4e] dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Loader2 className="w-3 h-3 animate-spin text-[#225d4e] dark:text-emerald-400 shrink-0" />
                      )}
                      <span className="truncate">{latestLiveStatus?.text || '处理中…'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void cancelActiveRun()}
                      className="text-[11px] text-zinc-400 hover:text-rose-500 shrink-0"
                    >
                      中止
                    </button>
                  </div>
                  {liveChatStreamText && (
                    <MarkdownProse content={liveChatStreamText} className="!text-[12px]" />
                  )}
                </div>
              </div>
            )}
          </>
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Fixed Bottom Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 shrink-0 border-t border-black/[0.07] dark:border-white/[0.08] space-y-2"
      >
        {project && (
          <div className="flex flex-wrap gap-1">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isAgentRunning}
                onClick={() => handleQuickAction(chip)}
                className="px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.09] text-[11px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 disabled:opacity-40 transition-colors"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <div className="rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50/70 dark:bg-[#141518] focus-within:border-[#225d4e] transition-colors">
          <textarea
            ref={inputRef}
            rows={2}
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                handleSubmit(e)
              }
            }}
            placeholder={
              mode === 'chat' || !project
                ? project
                  ? '提问或直接下达操作（改预算/物料/策略/导出）…'
                  : '新建客户/项目、查询或修改全局数据…'
                : selectedNode && activeStage === 'strategy'
                  ? `微调「${selectedNode.title}」…`
                  : '输入重算当前阶段产出的指令…'
            }
            className="w-full px-2.5 pt-2 pb-1 bg-transparent resize-none outline-none text-[12px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 leading-relaxed"
          />

          <div className="px-2 pb-1.5 flex items-center justify-between flex-nowrap gap-1.5">
            <div className="inline-flex rounded-md bg-black/[0.05] dark:bg-white/[0.07] p-0.5 text-[10.5px] shrink-0">
              <button
                type="button"
                onClick={() => setMode('chat')}
                className={`px-1.5 py-0.5 rounded transition-colors ${
                  mode === 'chat' || !project
                    ? 'bg-white dark:bg-[#24262C] text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                执行
              </button>
              {project && (
                <button
                  type="button"
                  onClick={() => setMode('mutate')}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    mode === 'mutate'
                      ? 'bg-white dark:bg-[#24262C] text-zinc-900 dark:text-zinc-100 font-medium'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  重算
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 flex-nowrap min-w-0">
              <ModelSwitcher compact />
              {isAgentRunning ? (
                <button
                  type="button"
                  onClick={() => void cancelActiveRun()}
                  className="w-6 h-6 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shrink-0"
                  title="中止"
                >
                  <Square className="w-2.5 h-2.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!promptInput.trim()}
                  className="w-6 h-6 rounded-full bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-30 text-white flex items-center justify-center transition-colors shrink-0"
                  title="发送"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </aside>
  )
}
