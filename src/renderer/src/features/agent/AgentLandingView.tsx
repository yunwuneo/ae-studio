import React, { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Compass,
  Cpu,
  FileText,
  FileUp,
  History,
  Layers,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Square,
  Trash2,
  Wrench,
  X
} from 'lucide-react'
import { formatBudgetDisplay } from '@shared/briefSync'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type {
  AICapability,
  AIProviderKind,
  AgentChatSuggestedAction,
  AgentToolCallRecord,
  EventType,
  PickedBriefFile,
  Project,
  ProjectStage
} from '@shared/types'
import { MarkdownProse } from '../../components/ui/MarkdownProse'
import { ModelSwitcher, ProviderLogo } from '../../components/ui/ModelSwitcher'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

const PROVIDER_LABEL: Record<AIProviderKind, string> = {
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

function getStageStatus(project: Project): { label: string; stage: ProjectStage } {
  if (!project.brief.isAligned) return { label: '01 Brief 对齐', stage: 'brief' }
  if (project.strategies.length === 0) return { label: '02 待出策略', stage: 'strategy' }
  if (project.execution.budgetItems.length === 0) return { label: '03 待拆报价', stage: 'execution' }
  return { label: STAGE_LABEL[project.stage], stage: project.stage }
}

function formatTime(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  return dt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

function formatThreadDate(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  const now = new Date()
  const sameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate()
  if (sameDay) return formatTime(iso)
  return `${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${formatTime(iso)}`
}

export const AgentLandingView: React.FC = () => {
  const {
    projects,
    clients,
    agentThreads,
    activeThreadId,
    agentHistoryDrawerOpen,
    landingDraftPrompt,
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    liveChatStreamText,
    startNewAgentThread,
    selectAgentThread,
    deleteAgentThread,
    setAgentHistoryDrawerOpen,
    updateActiveThreadContext,
    consumeLandingDraftPrompt,
    sendLandingAgentMessage,
    cancelActiveRun,
    selectProject,
    openClient,
    openLibrary,
    setStrategySubView,
    setExecutionSubView,
    setNavSection
  } = useWorkspaceStore()

  const activeThread = agentThreads.find((t) => t.id === activeThreadId) || agentThreads[0]
  const boundProject = activeThread?.projectId
    ? projects.find((p) => p.id === activeThread.projectId) || null
    : null
  const boundClient = !boundProject && activeThread?.clientId
    ? clients.find((c) => c.id === activeThread.clientId) || null
    : null
  const savedThreads = agentThreads.filter((t) => t.messages.length > 0)

  const [input, setInput] = useState('')
  const [historyQuery, setHistoryQuery] = useState('')
  const [attachedFiles, setAttachedFiles] = useState<PickedBriefFile[]>([])
  const [isDragging, setIsDragging] = useState(false)

  const dragCounter = useRef(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const feedEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!landingDraftPrompt) return
    const val = consumeLandingDraftPrompt()
    if (val) {
      setInput(val)
      requestAnimationFrame(() => textareaRef.current?.focus())
    }
  }, [landingDraftPrompt, consumeLandingDraftPrompt])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(180, Math.max(48, el.scrollHeight))}px`
  }, [input])

  const messages = activeThread?.messages || []
  const hasConversation = messages.length > 0
  const isLandingRun = Boolean(isAgentRunning && activeRunMeta?.source === 'landing')

  useEffect(() => {
    if (hasConversation) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [hasConversation, messages.length, isLandingRun, liveChatStreamText])

  const handlePickFiles = async (): Promise<void> => {
    const res = await window.aeStudio.pickBriefFiles()
    if (res.canceled || res.files.length === 0) return
    setAttachedFiles((prev) => {
      const seen = new Set(prev.map((f) => f.path))
      return [...prev, ...res.files.filter((f) => !seen.has(f.path))]
    })
    textareaRef.current?.focus()
  }

  const handleDrop = (e: React.DragEvent): void => {
    e.preventDefault()
    dragCounter.current = 0
    setIsDragging(false)
    const dropped = Array.from(e.dataTransfer.files || [])
    if (dropped.length === 0) return
    const next: PickedBriefFile[] = []
    for (const file of dropped) {
      const filePath = window.aeStudio.getPathForFile(file)
      if (!filePath) continue
      const ext = file.name.split('.').pop()?.toLowerCase() || ''
      next.push({ name: file.name, path: filePath, ext })
    }
    if (next.length > 0) {
      setAttachedFiles((prev) => {
        const seen = new Set(prev.map((f) => f.path))
        return [...prev, ...next.filter((f) => !seen.has(f.path))]
      })
      textareaRef.current?.focus()
    }
  }

  const handleSend = async (override?: {
    text?: string
    forceCapability?: AICapability
  }): Promise<void> => {
    const textToSend = override?.text ?? input
    if (!textToSend.trim() && attachedFiles.length === 0) return
    if (isAgentRunning) return
    const filesToSend = attachedFiles
    if (!override?.text) setInput('')
    setAttachedFiles([])
    await sendLandingAgentMessage({
      text: textToSend,
      files: filesToSend,
      forceCapability: override?.forceCapability
    })
  }

  const handleSuggestedAction = (action: AgentChatSuggestedAction): void => {
    if (action.kind === 'open_stage' && action.projectId && action.stage) {
      selectProject(action.projectId, action.stage)
      if (action.strategySubView) setStrategySubView(action.strategySubView)
      if (action.executionSubView) setExecutionSubView(action.executionSubView)
      return
    }
    if (action.kind === 'run_capability' && action.capability) {
      if (action.projectId && activeThread.projectId !== action.projectId) {
        updateActiveThreadContext({ projectId: action.projectId })
      }
      void handleSend({
        text:
          action.capability === 'brief_decode'
            ? '/brief 拆解当前项目 Brief'
            : action.capability === 'strategy_research'
              ? '/strategy 生成 3 套策略方向与 PPT 大纲'
              : '/execution 拆解报价估算、物料与倒排',
        forceCapability: action.capability
      })
      return
    }
    if (action.kind === 'open_clients') {
      openClient(action.clientId ?? null)
    } else if (action.kind === 'open_library') {
      openLibrary(
        action.libraryAssetId ? { assetId: action.libraryAssetId, scope: 'library' } : { scope: 'library' }
      )
    } else if (action.kind === 'open_projects') {
      setNavSection('projects')
    } else if (action.kind === 'open_settings') {
      setNavSection('settings')
    }
  }

  const handleOpenToolEntity = (tc: AgentToolCallRecord): void => {
    if (tc.status !== 'success' || !tc.entityId) return
    if (tc.entityType === 'client') {
      if (clients.some((c) => c.id === tc.entityId)) openClient(tc.entityId)
    } else if (tc.entityType === 'project' || tc.entityType === 'brief' || tc.entityType === 'strategy' || tc.entityType === 'execution') {
      if (projects.some((p) => p.id === tc.entityId)) {
        const stage: ProjectStage | undefined =
          tc.entityType === 'brief' || tc.entityType === 'strategy' || tc.entityType === 'execution'
            ? tc.entityType
            : undefined
        selectProject(tc.entityId, stage)
      }
    } else if (tc.entityType === 'library') {
      openLibrary({ assetId: tc.entityId, scope: 'library' })
    }
  }

  const quickIntents: Array<{
    label: string
    icon: React.ReactNode
    onClick: () => void
  }> = [
    {
      label: '拆解新 Brief',
      icon: <ClipboardList className="w-3.5 h-3.5" />,
      onClick: () => {
        updateActiveThreadContext({ projectId: null })
        setInput('/brief ')
        textareaRef.current?.focus()
      }
    },
    {
      label: '生成策略方案',
      icon: <Compass className="w-3.5 h-3.5" />,
      onClick: () => {
        const target = boundProject || projects[0]
        if (target) {
          updateActiveThreadContext({ projectId: target.id })
          void handleSend({
            text: '/strategy 基于已对齐 Brief 生成 3 套差异化策略方向与提案大纲',
            forceCapability: 'strategy_research'
          })
        } else {
          setInput('/brief ')
          textareaRef.current?.focus()
        }
      }
    },
    {
      label: '估算报价物料',
      icon: <Layers className="w-3.5 h-3.5" />,
      onClick: () => {
        const target = boundProject || projects[0]
        if (target) {
          updateActiveThreadContext({ projectId: target.id })
          void handleSend({
            text: '/execution 基于主推策略拆解初始报价估算、点位物料与倒排框架',
            forceCapability: 'execution_plan'
          })
        } else {
          setInput('帮我估算一场 50㎡ 商圈快闪的常规报价结构')
          textareaRef.current?.focus()
        }
      }
    },
    {
      label: '拟定客户确认话术',
      icon: <MessageSquare className="w-3.5 h-3.5" />,
      onClick: () => {
        const target = boundProject || projects[0]
        if (target) updateActiveThreadContext({ projectId: target.id })
        void handleSend({
          text: '根据当前待确认缺口，拟一段精炼专业的微信确认话术发给甲方。'
        })
      }
    }
  ]

  const composer = (
    <div className="w-full space-y-2">
      <div className="w-full rounded-2xl border border-black/[0.11] dark:border-white/[0.12] bg-white dark:bg-[#17181B] focus-within:border-[#225d4e] dark:focus-within:border-emerald-500/70 transition-colors">
        {/* Attached File Chips */}
        {attachedFiles.length > 0 && (
          <div className="px-4 pt-3 flex flex-wrap gap-1.5">
            {attachedFiles.map((file) => (
              <span
                key={file.path}
                className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[11.5px] text-zinc-700 dark:text-zinc-200"
              >
                <FileText className="w-3 h-3 text-zinc-400 shrink-0" />
                <span className="max-w-[200px] truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAttachedFiles((prev) => prev.filter((f) => f.path !== file.path))
                  }
                  aria-label={`移除 ${file.name}`}
                  className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void handleSend()
            }
          }}
          placeholder={
            boundProject
              ? `围绕「${boundProject.name}」提问或直接操作（改预算/物料/策略/导出），支持 /brief /strategy /execution`
              : boundClient
                ? `围绕「${boundClient.name}」的品牌档案与过往案例提问，或直接粘贴新 Brief`
                : '向 Agent 下达指令：建客户/建项目、贴入 Brief、查改数据或拖入文件'
          }
          className="w-full px-4 pt-3.5 pb-2 bg-transparent resize-none outline-none text-[14px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 leading-relaxed selectable"
        />

        {/* Strictly Single-Row Composer Footer (T3 Code Layout: Attach Left | Model + Send Right) */}
        <div className="px-3 pb-2.5 pt-1 flex items-center justify-between flex-nowrap gap-2">
          <button
            type="button"
            onClick={() => void handlePickFiles()}
            title="附加 Brief 文件（PDF / Word / PPT / Excel / 截图）"
            aria-label="附加 Brief 文件"
            className="w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.07] transition-colors shrink-0"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
            <ModelSwitcher />

            {isLandingRun ? (
              <button
                type="button"
                onClick={() => void cancelActiveRun()}
                title="中止当前任务"
                className="w-7 h-7 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center transition-opacity hover:opacity-85 shrink-0"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isAgentRunning || (!input.trim() && attachedFiles.length === 0)}
                onClick={() => void handleSend()}
                title="发送 (Enter)"
                className="w-7 h-7 rounded-full bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-30 text-white flex items-center justify-center transition-colors shrink-0"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quiet Context Sub-Bar Below Composer (T3 Code Style, Zero Boxy Borders) */}
      <div className="px-1.5 flex items-center justify-between gap-3 text-[12px] text-zinc-500 dark:text-zinc-400">
        <div className="flex items-center gap-2 min-w-0 flex-nowrap overflow-x-auto">
          <div className="inline-flex items-center gap-1 shrink-0">
            <Briefcase className="w-3.5 h-3.5 opacity-60 shrink-0" />
            <select
              aria-label="对话作用域"
              value={activeThread.projectId || ''}
              onChange={(e) =>
                updateActiveThreadContext({ projectId: e.target.value || null })
              }
              className="max-w-[180px] bg-transparent text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 outline-none truncate cursor-pointer"
            >
              <option value="">新建项目 / 全局</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {!boundProject && (
            <>
              <span className="text-zinc-300 dark:text-zinc-700 shrink-0">·</span>
              <select
                aria-label="活动类型预设"
                value={activeThread.eventType}
                onChange={(e) =>
                  updateActiveThreadContext({ eventType: e.target.value as EventType })
                }
                className="bg-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 outline-none cursor-pointer shrink-0"
              >
                <option value="popup">快闪 Pop-up</option>
                <option value="roadshow">路演巡展</option>
                <option value="booth">小型展会</option>
              </select>

              {clients.length > 0 && (
                <>
                  <span className="text-zinc-300 dark:text-zinc-700 shrink-0">·</span>
                  <select
                    aria-label="关联客户大脑"
                    value={activeThread.clientId || ''}
                    onChange={(e) =>
                      updateActiveThreadContext({ clientId: e.target.value || null })
                    }
                    className="max-w-[130px] bg-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 outline-none truncate cursor-pointer"
                  >
                    <option value="">未指定客户</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </>
          )}
        </div>

        <span className="text-[11px] font-mono text-zinc-400 shrink-0 hidden sm:inline">
          /brief · /strategy · /execution
        </span>
      </div>
    </div>
  )

  const recentProjects = projects.slice(0, 4)

  return (
    <div
      className="h-full flex flex-col overflow-hidden relative bg-[#F7F7F5] dark:bg-[#111214]"
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        dragCounter.current += 1
        setIsDragging(true)
      }}
      onDragOver={(e) => {
        e.preventDefault()
      }}
      onDragLeave={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        dragCounter.current = Math.max(0, dragCounter.current - 1)
        if (dragCounter.current === 0) setIsDragging(false)
      }}
      onDrop={handleDrop}
    >
      {/* Drag-and-Drop Overlay */}
      {isDragging && (
        <div className="absolute inset-4 z-30 rounded-xl border border-dashed border-[#225d4e] bg-white/92 dark:bg-[#17181B]/95 flex flex-col items-center justify-center text-[#225d4e] dark:text-emerald-300 pointer-events-none">
          <FileUp className="w-6 h-6 mb-2" />
          <div className="text-[13.5px] font-medium">松开附加 Brief 文件至对话框</div>
        </div>
      )}

      {/* Always-Visible Slim Thread & History Bar */}
      <div className="h-10 shrink-0 px-5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {hasConversation && (
            <span className="text-[12.5px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
              {activeThread.title}
            </span>
          )}
          {boundProject && (
            <button
              type="button"
              onClick={() => selectProject(boundProject.id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-[11.5px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors shrink-0"
            >
              <Briefcase className="w-3 h-3" />
              <span className="max-w-[160px] truncate">{boundProject.name}</span>
              <ArrowRight className="w-3 h-3 opacity-60" />
            </button>
          )}
          {boundClient && (
            <button
              type="button"
              onClick={() => openClient(boundClient.id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-[11.5px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors shrink-0"
            >
              <Building2 className="w-3 h-3" />
              <span className="max-w-[160px] truncate">{boundClient.name}</span>
              <ArrowRight className="w-3 h-3 opacity-60" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAgentHistoryDrawerOpen(true)}
            className="h-7 px-2 rounded-md inline-flex items-center gap-1.5 text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
          >
            <History className="w-3.5 h-3.5 opacity-75" />
            <span>历史对话</span>
            {savedThreads.length > 0 && (
              <span className="text-[11px] tabular-nums text-zinc-400">
                {savedThreads.length}
              </span>
            )}
          </button>

          {hasConversation && (
            <button
              type="button"
              onClick={() => startNewAgentThread()}
              className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新对话</span>
            </button>
          )}
        </div>
      </div>

      {!hasConversation ? (
        /* ==================== EMPTY LANDING STATE (>= 40% Whitespace, Centered Composer) ==================== */
        <div className="flex-1 min-h-0 overflow-y-auto px-6 flex flex-col items-center justify-center">
          <div className="w-full max-w-[700px] py-10 space-y-6">
            {/* Minimal Centered Anchor (T3 Code Proportions, Zero Marketing Fluff) */}
            <div className="flex flex-col items-center text-center space-y-1.5">
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-[#225d4e] dark:text-emerald-400" />
                <h1 className="text-[22px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {boundProject ? boundProject.name : boundClient ? boundClient.name : 'AE Studio'}
                </h1>
              </div>
              {boundProject && (
                <button
                  type="button"
                  onClick={() => selectProject(boundProject.id)}
                  className="inline-flex items-center gap-1 text-[12px] text-zinc-500 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
                >
                  <span>进入项目工作台</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {boundClient && (
                <button
                  type="button"
                  onClick={() => openClient(boundClient.id)}
                  className="inline-flex items-center gap-1 text-[12px] text-zinc-500 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
                >
                  <span>返回客户全页档案</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Centered Agent Composer */}
            {composer}

            {/* 4 Restrained Quick Intent Ghost Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {quickIntents.map((intent) => (
                <button
                  key={intent.label}
                  type="button"
                  disabled={isAgentRunning}
                  onClick={intent.onClick}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-transparent hover:bg-black/[0.035] dark:hover:bg-white/[0.05] text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-40 transition-colors"
                >
                  <span className="opacity-65">{intent.icon}</span>
                  <span>{intent.label}</span>
                </button>
              ))}
            </div>

            {/* Compact Hairline Recent Projects List (Strictly 3 Fields, Zero Cards) */}
            {recentProjects.length > 0 && (
              <div className="pt-4 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                    最近项目
                  </span>
                  <button
                    type="button"
                    onClick={() => setNavSection('projects')}
                    className="text-[11.5px] text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
                  >
                    全部 ({projects.length})
                  </button>
                </div>

                <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                  {recentProjects.map((project) => {
                    const status = getStageStatus(project)
                    return (
                      <div
                        key={project.id}
                        onClick={() => selectProject(project.id, status.stage)}
                        className="group py-2.5 px-1 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                            {project.name}
                          </span>
                          <span className="text-[11.5px] text-zinc-400 shrink-0">
                            {EVENT_DOMAIN_PRESETS[project.eventType].shortLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-4 shrink-0 text-[12px]">
                          <span className="text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                            {status.label}
                          </span>
                          <span className="text-zinc-400 tabular-nums">
                            {formatBudgetDisplay(project.budgetMin, project.budgetMax)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              updateActiveThreadContext({ projectId: project.id })
                              textareaRef.current?.focus()
                            }}
                            title="绑定到对话框"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-opacity"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ==================== ACTIVE CONVERSATION STREAM (Docked Composer) ==================== */
        <>
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 selectable">
            <div className="max-w-[740px] mx-auto space-y-6">
              {messages.map((msg) => (
                <div key={msg.id} className="space-y-2.5">
                  {msg.role === 'user' ? (
                    <div className="flex justify-end">
                      <div className="max-w-[82%] rounded-xl bg-black/[0.055] dark:bg-white/[0.08] px-3.5 py-2.5 text-[13.5px] text-zinc-900 dark:text-zinc-100 leading-relaxed space-y-1.5">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {msg.attachments.map((name) => (
                              <span
                                key={name}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/80 dark:bg-black/25 text-[11px] text-zinc-600 dark:text-zinc-300"
                              >
                                <FileText className="w-3 h-3 opacity-70" />
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                        {msg.providerUsed && (
                          <ProviderLogo kind={msg.providerUsed} className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="font-medium text-zinc-500 dark:text-zinc-400">
                          {msg.providerUsed ? PROVIDER_LABEL[msg.providerUsed] : 'Agent'}
                        </span>
                        <span className="tabular-nums">{formatTime(msg.createdAt)}</span>
                      </div>

                      {/* Compact Hairline Tool Execution Receipts */}
                      {msg.toolCalls && msg.toolCalls.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {msg.toolCalls.map((tc) => {
                            const clickable =
                              tc.status === 'success' &&
                              Boolean(tc.entityId) &&
                              ['client', 'project', 'brief', 'strategy', 'execution', 'library'].includes(
                                tc.entityType || ''
                              )
                            const body = (
                              <>
                                {tc.status === 'success' ? (
                                  <CheckCircle2 className="w-3 h-3 text-[#225d4e] dark:text-emerald-400 shrink-0" />
                                ) : (
                                  <AlertCircle className="w-3 h-3 text-rose-500 shrink-0" />
                                )}
                                <span className="truncate max-w-[240px]">{tc.label}</span>
                              </>
                            )
                            return clickable ? (
                              <button
                                key={tc.id}
                                type="button"
                                onClick={() => handleOpenToolEntity(tc)}
                                title={tc.summary}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white/80 dark:bg-[#17181B] text-[11.5px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
                              >
                                {body}
                              </button>
                            ) : (
                              <span
                                key={tc.id}
                                title={tc.summary}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-[11.5px] text-zinc-500 dark:text-zinc-400"
                              >
                                {body}
                              </span>
                            )
                          })}
                        </div>
                      )}

                      {msg.isError ? (
                        <div className="flex items-start gap-2 text-[13px] text-rose-600 dark:text-rose-400">
                          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                          <span>{msg.content}</span>
                        </div>
                      ) : (
                        <MarkdownProse content={msg.content} />
                      )}

                      {/* Structured Workspace Artifact Link (Hairline, 3 Fields) */}
                      {msg.artifact && (
                        <div
                          onClick={() =>
                            selectProject(msg.artifact!.projectId, msg.artifact!.stage)
                          }
                          className="group cursor-pointer rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/60 px-4 py-3 flex items-center justify-between gap-4 transition-colors"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {msg.artifact.title}
                            </div>
                            <div className="text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {msg.artifact.projectName} · {msg.artifact.meta}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#225d4e] dark:text-emerald-300 shrink-0">
                            {msg.artifact.ctaLabel}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      )}

                      {/* Suggested Follow-up Ghost Pills */}
                      {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {msg.suggestedActions.map((act) => (
                            <button
                              key={act.label}
                              type="button"
                              disabled={isAgentRunning}
                              onClick={() => handleSuggestedAction(act)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-[12px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 disabled:opacity-40 transition-colors"
                            >
                              <span>{act.label}</span>
                              <ArrowRight className="w-3 h-3 opacity-60" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Ephemeral Live Streaming Turn */}
              {isLandingRun && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                    {latestLiveStatus?.phase === 'tool' ? (
                      <Wrench className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400" />
                    ) : (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#225d4e] dark:text-emerald-400" />
                    )}
                    <span className="truncate">
                      {latestLiveStatus?.text || '正在执行…'}
                    </span>
                  </div>
                  {liveChatStreamText && <MarkdownProse content={liveChatStreamText} />}
                </div>
              )}

              <div ref={feedEndRef} />
            </div>
          </div>

          {/* Fixed Bottom Composer Dock */}
          <div className="shrink-0 px-6 pb-4 pt-2 border-t border-black/[0.06] dark:border-white/[0.07] bg-[#F7F7F5] dark:bg-[#111214]">
            <div className="max-w-[740px] mx-auto">{composer}</div>
          </div>
        </>
      )}

      {/* Right Slide-Over Agent Conversation History Drawer */}
      <SlideOverDrawer
        open={agentHistoryDrawerOpen}
        title="历史对话"
        subtitle={`共 ${savedThreads.length} 条记录`}
        widthClass="w-[400px]"
        onClose={() => setAgentHistoryDrawerOpen(false)}
        headerActions={
          <button
            type="button"
            onClick={() => startNewAgentThread()}
            className="h-7 px-2 rounded-md text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            新对话
          </button>
        }
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="搜索历史对话…"
              className="w-full h-8 pl-8 pr-7 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
            />
            {historyQuery && (
              <button
                type="button"
                onClick={() => setHistoryQuery('')}
                aria-label="清空搜索"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {(() => {
            const q = historyQuery.trim().toLowerCase()
            const list = q
              ? savedThreads.filter(
                  (t) =>
                    t.title.toLowerCase().includes(q) ||
                    t.messages.some((m) => m.content.toLowerCase().includes(q))
                )
              : savedThreads

            if (list.length === 0) {
              return (
                <div className="py-16 text-center text-[12.5px] text-zinc-400">
                  {savedThreads.length === 0 ? '暂无历史对话' : '没有匹配的对话记录'}
                </div>
              )
            }

            return (
              <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {list.map((thread) => {
                  const isCurrent = thread.id === activeThreadId
                  const proj = thread.projectId
                    ? projects.find((p) => p.id === thread.projectId)
                    : null
                  return (
                    <div
                      key={thread.id}
                      onClick={() => selectAgentThread(thread.id)}
                      className={`group py-3 px-1.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-black/[0.045] dark:bg-white/[0.06]'
                          : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate">
                          {thread.title}
                        </div>
                        <div className="text-[11.5px] text-zinc-400 truncate tabular-nums">
                          {proj ? `${proj.name} · ` : ''}
                          {thread.messages.length} 条消息
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-zinc-400 tabular-nums">
                          {formatThreadDate(thread.updatedAt)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void deleteAgentThread(thread.id)
                          }}
                          title="删除对话"
                          aria-label="删除对话"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-rose-500 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}
        </div>
      </SlideOverDrawer>
    </div>
  )
}
