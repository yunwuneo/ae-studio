import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileText,
  FileUp,
  History,
  Layers,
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
import type {
  AICapability,
  AIProviderKind,
  AgentChatSuggestedAction,
  AgentToolCallRecord,
  EventType,
  PickedBriefFile,
  ProjectStage
} from '@shared/types'
import { BrandMark } from '../../components/ui/BrandMark'
import { MarkdownProse } from '../../components/ui/MarkdownProse'
import { ModelSwitcher, ProviderLogo } from '../../components/ui/ModelSwitcher'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { TickMeter } from '../../components/ui/TickMeter'
import { useStickToBottom } from '../../components/ui/motion'
import { getProjectProgress } from '../projects/projectProgress'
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

interface SlashCommandItem {
  command: string
  capability: AICapability
  description: string
  icon: React.ReactNode
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    command: '/brief',
    capability: 'brief_decode',
    description: '拆解需求与对齐追问',
    icon: <ClipboardList className="w-3.5 h-3.5" />
  },
  {
    command: '/strategy',
    capability: 'strategy_research',
    description: '生成多套策略创意与大纲',
    icon: <Compass className="w-3.5 h-3.5" />
  },
  {
    command: '/execution',
    capability: 'execution_plan',
    description: '拆解初始报价、物料与倒排',
    icon: <Layers className="w-3.5 h-3.5" />
  }
]

function truncateName(name: string, max = 8): string {
  return name.length > max ? `${name.slice(0, max)}…` : name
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
    setNavSection,
    notify
  } = useWorkspaceStore()

  const activeThread = agentThreads.find((t) => t.id === activeThreadId) || agentThreads[0]
  const boundProject = activeThread?.projectId
    ? projects.find((p) => p.id === activeThread.projectId) || null
    : null
  const boundClient =
    !boundProject && activeThread?.clientId
      ? clients.find((c) => c.id === activeThread.clientId) || null
      : null
  const savedThreads = agentThreads.filter((t) => t.messages.length > 0)

  const [input, setInput] = useState('')
  const [historyQuery, setHistoryQuery] = useState('')
  const [attachedFiles, setAttachedFiles] = useState<PickedBriefFile[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [slashDismissed, setSlashDismissed] = useState(false)
  const [slashActiveIndex, setSlashActiveIndex] = useState(0)
  const [scopePulse, setScopePulse] = useState(false)

  const dragCounter = useRef(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const feedScrollRef = useRef<HTMLDivElement>(null)
  const scopeSelectRef = useRef<HTMLSelectElement>(null)
  const scopePulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (scopePulseTimerRef.current) clearTimeout(scopePulseTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!landingDraftPrompt) return
    const val = consumeLandingDraftPrompt()
    if (val) {
      setInput(val)
      setSlashDismissed(false)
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

  const { isAtBottom, scrollToBottom } = useStickToBottom(
    feedScrollRef,
    [messages.length, isLandingRun, liveChatStreamText],
    80
  )

  const slashQuery = useMemo(() => {
    if (!input.startsWith('/')) return null
    if (/\s/.test(input)) return null
    return input.toLowerCase()
  }, [input])

  const filteredSlashCommands = useMemo(() => {
    if (slashQuery === null) return []
    return SLASH_COMMANDS.filter((item) => item.command.startsWith(slashQuery))
  }, [slashQuery])

  const slashMenuOpen = slashQuery !== null && !slashDismissed && filteredSlashCommands.length > 0

  useEffect(() => {
    setSlashActiveIndex(0)
  }, [slashQuery])

  const promptSelectScopeProject = (hint: string): void => {
    if (projects.length === 0) {
      notify('当前还没有项目，可先发送 /brief 新建并拆解', 'info')
      setInput('/brief ')
      setSlashDismissed(true)
      textareaRef.current?.focus()
      return
    }
    scopeSelectRef.current?.focus()
    setScopePulse(true)
    if (scopePulseTimerRef.current) clearTimeout(scopePulseTimerRef.current)
    scopePulseTimerRef.current = setTimeout(() => setScopePulse(false), 1600)
    notify(hint, 'info')
  }

  const handleSelectSlashCommand = (item: SlashCommandItem): void => {
    setInput(`${item.command} `)
    setSlashDismissed(false)
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    })
  }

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
    setSlashDismissed(false)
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
    } else if (
      tc.entityType === 'project' ||
      tc.entityType === 'brief' ||
      tc.entityType === 'strategy' ||
      tc.entityType === 'execution'
    ) {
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

  const boundShort = boundProject ? truncateName(boundProject.name) : null

  const quickIntents: Array<{
    key: string
    label: string
    icon: React.ReactNode
    onClick: () => void
  }> = [
    {
      key: 'brief',
      label: '拆解新 Brief',
      icon: <ClipboardList className="w-3.5 h-3.5" />,
      onClick: () => {
        updateActiveThreadContext({ projectId: null })
        setInput('/brief ')
        setSlashDismissed(true)
        textareaRef.current?.focus()
      }
    },
    {
      key: 'strategy',
      label: boundShort ? `生成策略 · ${boundShort}` : '生成策略方案',
      icon: <Compass className="w-3.5 h-3.5" />,
      onClick: () => {
        if (!boundProject) {
          promptSelectScopeProject('请先在输入框下方选择作用域项目，再生成策略方案')
          return
        }
        void handleSend({
          text: '/strategy 基于已对齐 Brief 生成 3 套差异化策略方向与提案大纲',
          forceCapability: 'strategy_research'
        })
      }
    },
    {
      key: 'execution',
      label: boundShort ? `估算报价 · ${boundShort}` : '估算报价物料',
      icon: <Layers className="w-3.5 h-3.5" />,
      onClick: () => {
        if (!boundProject) {
          promptSelectScopeProject('请先在输入框下方选择作用域项目，再拆解报价物料')
          return
        }
        void handleSend({
          text: '/execution 基于主推策略拆解初始报价估算、点位物料与倒排框架',
          forceCapability: 'execution_plan'
        })
      }
    },
    {
      key: 'client-reply',
      label: boundShort ? `确认话术 · ${boundShort}` : '拟定客户确认话术',
      icon: <MessageSquare className="w-3.5 h-3.5" />,
      onClick: () => {
        if (!boundProject) {
          promptSelectScopeProject('请先在输入框下方选择作用域项目，再拟定确认话术')
          return
        }
        void handleSend({
          text: '根据当前待确认缺口，拟一段精炼专业的微信确认话术发给甲方。'
        })
      }
    }
  ]

  const canSend = !isAgentRunning && (input.trim().length > 0 || attachedFiles.length > 0)

  const composer = (
    <div className="relative w-full space-y-2">
      {/* Scroll-to-latest ghost pill when user scrolls up in active conversation */}
      {hasConversation && !isAtBottom && (
        <div className="pointer-events-none absolute -top-11 left-0 right-0 flex justify-center z-20">
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="pointer-events-auto ae-popover-up ae-press ae-btn-secondary h-7 px-3 rounded-full border border-black/[0.1] dark:border-white/[0.12] bg-white/95 dark:bg-[#191B1F]/95 backdrop-blur-md text-[12px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 shadow-[0_4px_14px_rgba(0,0,0,0.08)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.42)] inline-flex items-center gap-1"
          >
            <span>回到最新</span>
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline `/` Slash Command Menu */}
      {slashMenuOpen && (
        <div
          role="listbox"
          aria-label="快捷指令"
          className="ae-popover-up absolute left-0 right-0 bottom-full mb-2 z-30 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] shadow-[0_12px_32px_rgba(0,0,0,0.1)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.48)] overflow-hidden py-1"
        >
          {filteredSlashCommands.map((cmd, idx) => {
            const active = idx === slashActiveIndex
            return (
              <button
                key={cmd.command}
                type="button"
                role="option"
                aria-selected={active}
                onMouseEnter={() => setSlashActiveIndex(idx)}
                onMouseDown={(e) => {
                  // Preserve textarea focus cleanly
                  e.preventDefault()
                }}
                onClick={() => handleSelectSlashCommand(cmd)}
                className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                  active
                    ? 'bg-[#225d4e]/[0.08] dark:bg-emerald-500/14 text-zinc-900 dark:text-zinc-50'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={
                      active
                        ? 'text-[#225d4e] dark:text-emerald-400 shrink-0'
                        : 'text-zinc-500 dark:text-zinc-400 shrink-0'
                    }
                  >
                    {cmd.icon}
                  </span>
                  <span className="font-mono text-[12.5px] font-medium shrink-0">
                    {cmd.command}
                  </span>
                  <span className="text-[12px] text-zinc-500 dark:text-zinc-400 truncate">
                    {cmd.description}
                  </span>
                </span>
                {active && (
                  <kbd className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
                    Enter
                  </kbd>
                )}
              </button>
            )
          })}
        </div>
      )}

      <div className="ae-composer w-full rounded-2xl border border-black/[0.11] dark:border-white/[0.12] bg-white dark:bg-[#17181B] focus-within:border-[#225d4e] dark:focus-within:border-emerald-500/75">
        {/* Attached File Chips */}
        {attachedFiles.length > 0 && (
          <div className="px-4 pt-3 flex flex-wrap gap-1.5">
            {attachedFiles.map((file) => (
              <span
                key={file.path}
                className="ae-chip-in inline-flex items-center gap-1.5 pl-2 pr-1.5 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-[11.5px] text-zinc-700 dark:text-zinc-200"
              >
                <FileText className="w-3 h-3 text-[#225d4e] dark:text-emerald-400 shrink-0" />
                <span className="max-w-[200px] truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAttachedFiles((prev) => prev.filter((f) => f.path !== file.path))
                  }
                  aria-label={`移除 ${file.name}`}
                  className="ae-press text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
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
          onChange={(e) => {
            setInput(e.target.value)
            setSlashDismissed(false)
          }}
          onKeyDown={(e) => {
            if (slashMenuOpen) {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setSlashActiveIndex((i) => (i + 1) % filteredSlashCommands.length)
                return
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault()
                setSlashActiveIndex(
                  (i) => (i - 1 + filteredSlashCommands.length) % filteredSlashCommands.length
                )
                return
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                setSlashDismissed(true)
                return
              }
              if (
                (e.key === 'Enter' || e.key === 'Tab') &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault()
                const chosen = filteredSlashCommands[slashActiveIndex]
                if (chosen) handleSelectSlashCommand(chosen)
                return
              }
            }

            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void handleSend()
            }
          }}
          placeholder={
            boundProject
              ? `围绕「${boundProject.name}」提问或直接操作，输入 / 查看快捷指令`
              : boundClient
                ? `围绕「${boundClient.name}」的品牌档案与过往案例提问，或直接粘贴新 Brief`
                : '向 Agent 下达指令：建客户/建项目、贴入 Brief、拖入文件，或输入 / 选择指令'
          }
          className="w-full px-4 pt-3.5 pb-2 bg-transparent resize-none outline-none text-[14px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 leading-relaxed selectable"
        />

        {/* Strictly Single-Row Composer Footer (Attach Left | Model + Send Right) */}
        <div className="px-3 pb-2.5 pt-1 flex items-center justify-between flex-nowrap gap-2">
          <button
            type="button"
            onClick={() => void handlePickFiles()}
            title="附加 Brief 文件（PDF / Word / PPT / Excel / 截图）"
            aria-label="附加 Brief 文件"
            className="ae-press group w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] shrink-0"
          >
            <Paperclip className="w-4 h-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-12" />
          </button>

          <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
            <ModelSwitcher />

            {isLandingRun ? (
              <button
                type="button"
                onClick={() => void cancelActiveRun()}
                title="中止当前任务"
                aria-label="中止当前任务"
                className="ae-press w-7 h-7 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center hover:opacity-85 dark:hover:bg-white shrink-0"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSend}
                onClick={() => void handleSend()}
                title="发送 (Enter)"
                aria-label="发送"
                style={{
                  transition:
                    'transform var(--dur-commit) var(--ease-tactile), background-color 180ms ease, color 160ms ease, box-shadow 180ms ease'
                }}
                className={`group w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                  canSend
                    ? 'ae-btn-primary scale-100'
                    : 'bg-black/[0.08] dark:bg-white/[0.1] text-zinc-400 dark:text-zinc-500 scale-[0.92] cursor-not-allowed'
                }`}
              >
                <ArrowUp className="w-4 h-4 transition-transform duration-150 group-hover:-translate-y-[1px]" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quiet Context Sub-Bar Below Composer (Zero Boxy Borders, No Duplicate Slash Mono Hint) */}
      <div className="px-1.5 flex items-center justify-between gap-3 text-[12px] text-zinc-500 dark:text-zinc-400">
        <div className="flex items-center gap-2 min-w-0 flex-nowrap overflow-x-auto">
          <div
            className={`inline-flex items-center gap-1 shrink-0 rounded-md px-1 -ml-1 transition-colors duration-200 ${
              scopePulse
                ? 'bg-[#225d4e]/[0.12] dark:bg-emerald-500/18 text-[#225d4e] dark:text-emerald-300'
                : ''
            }`}
          >
            <Briefcase className="w-3.5 h-3.5 opacity-70 shrink-0" />
            <select
              ref={scopeSelectRef}
              aria-label="对话作用域"
              value={activeThread.projectId || ''}
              onChange={(e) =>
                updateActiveThreadContext({ projectId: e.target.value || null })
              }
              className="max-w-[190px] rounded bg-transparent text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 outline-none focus-visible:ring-1 focus-visible:ring-[#225d4e]/55 dark:focus-visible:ring-emerald-400/55 truncate cursor-pointer"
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
                className="rounded bg-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 outline-none focus-visible:ring-1 focus-visible:ring-[#225d4e]/55 dark:focus-visible:ring-emerald-400/55 cursor-pointer shrink-0"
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
                    className="max-w-[140px] rounded bg-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 outline-none focus-visible:ring-1 focus-visible:ring-[#225d4e]/55 dark:focus-visible:ring-emerald-400/55 truncate cursor-pointer"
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
      {/* Architectural Drag-and-Drop Overlay */}
      {isDragging && (
        <div className="ae-view-enter absolute inset-4 z-30 rounded-2xl border border-dashed border-[#225d4e] dark:border-emerald-400 bg-white/92 dark:bg-[#17181B]/95 backdrop-blur-sm flex flex-col items-center justify-center text-[#225d4e] dark:text-emerald-300 pointer-events-none">
          <span className="absolute top-3 left-3 w-3 h-3 border-t-2 border-l-2 border-[#225d4e]/55 dark:border-emerald-400/55 rounded-tl-sm" />
          <span className="absolute top-3 right-3 w-3 h-3 border-t-2 border-r-2 border-[#225d4e]/55 dark:border-emerald-400/55 rounded-tr-sm" />
          <span className="absolute bottom-3 left-3 w-3 h-3 border-b-2 border-l-2 border-[#225d4e]/55 dark:border-emerald-400/55 rounded-bl-sm" />
          <span className="absolute bottom-3 right-3 w-3 h-3 border-b-2 border-r-2 border-[#225d4e]/55 dark:border-emerald-400/55 rounded-br-sm" />
          <FileUp className="w-6 h-6 mb-2" />
          <div className="text-[13.5px] font-medium">松开附加 Brief 文件至对话框</div>
          <div className="mt-1 text-[11.5px] text-zinc-500 dark:text-zinc-400">
            PDF · Word · PPT · Excel · 截图
          </div>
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
              className="ae-press group inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-[11.5px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 shrink-0"
            >
              <Briefcase className="w-3 h-3" />
              <span className="max-w-[160px] truncate">{boundProject.name}</span>
              <ArrowRight className="w-3 h-3 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
          )}
          {boundClient && (
            <button
              type="button"
              onClick={() => openClient(boundClient.id)}
              className="ae-press group inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-[11.5px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 shrink-0"
            >
              <Building2 className="w-3 h-3" />
              <span className="max-w-[160px] truncate">{boundClient.name}</span>
              <ArrowRight className="w-3 h-3 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAgentHistoryDrawerOpen(true)}
            className="ae-press h-7 px-2 rounded-md inline-flex items-center gap-1.5 text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            <History className="w-3.5 h-3.5 opacity-75" />
            <span>历史对话</span>
            {savedThreads.length > 0 && (
              <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                {savedThreads.length}
              </span>
            )}
          </button>

          {hasConversation && (
            <button
              type="button"
              onClick={() => startNewAgentThread()}
              className="ae-press group h-7 px-2 rounded-md inline-flex items-center gap-1 text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <Plus className="w-3.5 h-3.5 transition-transform duration-200 group-hover:rotate-90" />
              <span>新对话</span>
            </button>
          )}
        </div>
      </div>

      {!hasConversation ? (
        /* ==================== EMPTY LANDING STATE (>= 40% Whitespace, Atelier Desk) ==================== */
        <div className="relative flex-1 min-h-0 overflow-y-auto px-6 flex flex-col items-center justify-center">
          {/* Whisper-subtle drafting desk grid */}
          <div className="absolute inset-0 ae-atelier-grid pointer-events-none" />

          <div className="relative z-10 w-full max-w-[700px] py-10 space-y-6">
            {/* Minimal Centered Spatial Anchor / Contextual Status Line */}
            <div className="flex flex-col items-center text-center space-y-2.5">
              {boundProject ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <BrandMark interactive className="w-7 h-7 shrink-0" />
                    <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-900 dark:text-zinc-100">
                      {boundProject.name}
                    </h1>
                  </div>
                  <div className="flex items-center gap-3 text-[12px] text-zinc-500 dark:text-zinc-400">
                    <TickMeter
                      steps={getProjectProgress(boundProject).tickSteps}
                      activeIndex={getProjectProgress(boundProject).activeIndex}
                      size="xs"
                    />
                    <button
                      type="button"
                      onClick={() => selectProject(boundProject.id)}
                      className="group inline-flex items-center gap-1 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
                    >
                      <span>打开项目</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </>
              ) : boundClient ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <BrandMark interactive className="w-7 h-7 shrink-0" />
                    <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-900 dark:text-zinc-100">
                      {boundClient.name}
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={() => openClient(boundClient.id)}
                    className="group inline-flex items-center gap-1 text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
                  >
                    <span>返回客户全页档案</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2.5">
                  <BrandMark interactive className="w-7 h-7 shrink-0" />
                  <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-900 dark:text-zinc-100">
                    AE Studio
                  </h1>
                </div>
              )}
            </div>

            {/* Centered Agent Composer */}
            {composer}

            {/* 4 Restrained Quick Intent Tactile Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {quickIntents.map((intent) => (
                <button
                  key={intent.key}
                  type="button"
                  disabled={isAgentRunning}
                  onClick={intent.onClick}
                  className="ae-press ae-btn-secondary group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-white/55 dark:bg-white/[0.025] hover:bg-white dark:hover:bg-white/[0.06] hover:border-[#225d4e]/35 dark:hover:border-emerald-400/35 text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-40"
                >
                  <span className="opacity-65 group-hover:opacity-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-400 transition-colors">
                    {intent.icon}
                  </span>
                  <span className="truncate max-w-[200px]">{intent.label}</span>
                </button>
              ))}
            </div>

            {/* Compact Hairline Recent Projects List (Strictly 3 Fields: TickMeter + Name | Budget) */}
            {recentProjects.length > 0 && (
              <div className="pt-4 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    最近项目
                  </span>
                  <button
                    type="button"
                    onClick={() => setNavSection('projects')}
                    className="group inline-flex items-center gap-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors tabular-nums"
                  >
                    <span>全部 ({projects.length})</span>
                    <ArrowRight className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150" />
                  </button>
                </div>

                <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                  {recentProjects.map((project) => {
                    const progress = getProjectProgress(project)
                    return (
                      <div
                        key={project.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => selectProject(project.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            if (e.target !== e.currentTarget) return
                            e.preventDefault()
                            selectProject(project.id)
                          }
                        }}
                        className="ae-row group py-2.5 pl-2.5 pr-1.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TickMeter
                            steps={progress.tickSteps}
                            activeIndex={progress.activeIndex}
                            size="xs"
                          />
                          <span className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                            {project.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 text-[12px]">
                          <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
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
                            aria-label={`绑定「${project.name}」到对话框`}
                            className="ae-press opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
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
          <div
            ref={feedScrollRef}
            className="flex-1 min-h-0 overflow-y-auto px-6 py-6 selectable"
          >
            <div className="max-w-[740px] mx-auto space-y-6">
              {messages.map((msg) => (
                <div key={msg.id} className="ae-message-in space-y-2.5">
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
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {msg.providerUsed && (
                          <ProviderLogo kind={msg.providerUsed} className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="font-medium text-zinc-600 dark:text-zinc-300">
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
                                className="ae-press ae-chip-in inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white/85 dark:bg-[#17181B] text-[11.5px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300"
                              >
                                {body}
                              </button>
                            ) : (
                              <span
                                key={tc.id}
                                title={tc.summary}
                                className="ae-chip-in inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-[11.5px] text-zinc-500 dark:text-zinc-400"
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

                      {/* Structured Workspace Artifact Link (Hairline Drafting Spine) */}
                      {msg.artifact && (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            selectProject(msg.artifact!.projectId, msg.artifact!.stage)
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              selectProject(msg.artifact!.projectId, msg.artifact!.stage)
                            }
                          }}
                          className="ae-press group relative cursor-pointer rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/60 pl-4 pr-4 py-3 flex items-center justify-between gap-4 overflow-hidden"
                        >
                          <span className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full bg-[#225d4e]/65 dark:bg-emerald-400/70 group-hover:bg-[#225d4e] dark:group-hover:bg-emerald-400 transition-colors" />
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                              {msg.artifact.title}
                            </div>
                            <div className="text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {msg.artifact.projectName} · {msg.artifact.meta}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#225d4e] dark:text-emerald-300 shrink-0">
                            {msg.artifact.ctaLabel}
                            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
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
                              className="ae-press group inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white/50 dark:bg-white/[0.02] text-[12px] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300 disabled:opacity-40"
                            >
                              <span>{act.label}</span>
                              <ArrowRight className="w-3 h-3 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5" />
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
                <div className="ae-message-in space-y-2.5">
                  <div className="flex items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                    {latestLiveStatus?.phase === 'tool' ? (
                      <Wrench className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400 ae-breathe" />
                    ) : (
                      <span className="relative flex w-3 h-3 items-center justify-center shrink-0">
                        <span className="absolute inset-0 rounded-full bg-[#225d4e]/45 dark:bg-emerald-400/45 ae-pulse-ring" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400" />
                      </span>
                    )}
                    <span className="truncate">{latestLiveStatus?.text || '正在推演…'}</span>
                  </div>
                  {liveChatStreamText && <MarkdownProse content={liveChatStreamText} />}
                </div>
              )}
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
            <Search className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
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
                <div className="py-16 text-center text-[12.5px] text-zinc-500 dark:text-zinc-400">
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
                      role="button"
                      tabIndex={0}
                      onClick={() => selectAgentThread(thread.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          if (e.target !== e.currentTarget) return
                          e.preventDefault()
                          selectAgentThread(thread.id)
                        }
                      }}
                      className={`ae-row group py-3 pl-2.5 pr-1.5 flex items-center justify-between gap-3 cursor-pointer ${
                        isCurrent
                          ? 'bg-black/[0.045] dark:bg-white/[0.06]'
                          : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate">
                          {thread.title}
                        </div>
                        <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                          {proj ? `${proj.name} · ` : ''}
                          {thread.messages.length} 条消息
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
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
                          className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-rose-500 transition-opacity"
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
