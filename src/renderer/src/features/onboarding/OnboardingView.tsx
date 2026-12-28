import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Building2,
  Check,
  ClipboardList,
  HardDrive,
  Layers,
  MessageSquare,
  Monitor,
  Moon,
  RotateCcw,
  Sparkles,
  Sun
} from 'lucide-react'
import { PROVIDER_MODEL_CATALOG } from '@shared/presets'
import type { AICapability, AIProviderKind, AISettings, ProviderDetectionResult } from '@shared/types'
import { BrandMark } from '../../components/ui/BrandMark'
import { useReducedMotion } from '../../components/ui/motion'
import { ProviderLogo } from '../../components/ui/ProviderLogo'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { modKeyLabel } from '../../components/ui/shortcut'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { AgentScanStep } from './AgentScanStep'

const STEP_LABELS = ['核心能力', '使用指引', '本机 AI', '就绪'] as const

const CORE_MODULES = [
  {
    id: 'agent',
    index: '00',
    title: 'Agent 对话入口',
    shortDesc: '拖入 Brief 即建项',
    icon: MessageSquare,
    summary: '粘贴微信记录或拖入附件，直接建项并拆解需求。',
    outputs: ['自由客策咨询与核价', '附件自动识别建项', '对话结果直达工作台']
  },
  {
    id: 'brief',
    index: '01',
    title: 'Brief 拆解对齐',
    shortDesc: '缺口雷达与追问卡片',
    icon: ClipboardList,
    summary: '提取目标与红线，列出缺口追问卡与对齐基准。',
    outputs: ['目标与红线提炼', '缺口雷达与追问标记', '需求基准快照']
  },
  {
    id: 'strategy',
    index: '02',
    title: '策略创意工坊',
    shortDesc: '多方向 · 脑图 · PPT',
    icon: Sparkles,
    summary: '同源联动方向对比、可扩写导图、灵感与大纲。',
    outputs: ['多套策略方向对比', '节点级扩写思维导图', '导出可编辑 .pptx 提案']
  },
  {
    id: 'execution',
    index: '03',
    title: '报价与物料框架',
    shortDesc: '点位 · 报价 · 倒排',
    icon: Layers,
    summary: '按定稿方案拆解点位、工艺尺寸与预算区间。',
    outputs: ['点位物料与工艺表', '预算区间与降本建议', '导出多表 .xlsx 报价']
  }
] as const

const SLASH_COMMANDS = [
  { cmd: '/brief', desc: '拆解客户需求与缺口雷达' },
  { cmd: '/strategy', desc: '生成多套差异化策略方向' },
  { cmd: '/execution', desc: '拆解报价区间与物料点位' }
] as const

const CORE_ROUTING_CAPABILITIES: AICapability[] = [
  'agent_chat',
  'brief_decode',
  'strategy_research',
  'creative_refine',
  'execution_plan'
]

const LOCAL_PRIORITY: AIProviderKind[] = [
  'local-antigravity',
  'local-codex',
  'local-claude-code',
  'local-kimi-code'
]

const PROVIDER_DISPLAY_NAMES: Record<AIProviderKind, string> = {
  'local-antigravity': 'Google Antigravity',
  'local-codex': 'OpenAI Codex',
  'local-claude-code': 'Claude Code',
  'local-kimi-code': 'Kimi Code',
  'api-openai-compat': 'OpenAI 兼容 API',
  'api-anthropic': 'Anthropic Claude API',
  'api-gemini': 'Google Gemini API',
  'api-image': '独立生图 API',
  'builtin-demo': '离线推演兜底'
}

function pickFallbackProvider(
  primary: AIProviderKind,
  detections: ProviderDetectionResult[],
  settings: AISettings
): AIProviderKind {
  for (const kind of LOCAL_PRIORITY) {
    if (kind === primary) continue
    if (detections.some((d) => d.kind === kind && d.available)) return kind
  }
  for (const kind of ['api-openai-compat', 'api-anthropic', 'api-gemini'] as AIProviderKind[]) {
    if (kind === primary) continue
    if (settings.providers[kind]?.apiKey?.trim()) return kind
  }
  return 'builtin-demo'
}

function applyPrimaryToSettings(
  current: AISettings,
  primary: AIProviderKind,
  detections: ProviderDetectionResult[],
  modelOverride?: string
): AISettings {
  const det = detections.find((d) => d.kind === primary)
  const catalog = PROVIDER_MODEL_CATALOG[primary]
  const resolvedModel =
    modelOverride ||
    det?.defaultModel ||
    current.providers[primary]?.defaultModel ||
    catalog?.defaultModel
  const matchedModel = (det?.models || catalog?.models || []).find((m) => m.id === resolvedModel)
  const resolvedEffort = matchedModel?.defaultEffort || det?.defaultEffort || catalog?.defaultEffort
  const fallback = pickFallbackProvider(primary, detections, current)

  const nextProviders = { ...current.providers }
  if (nextProviders[primary]) {
    nextProviders[primary] = { ...nextProviders[primary], enabled: true }
  }
  if (fallback !== 'builtin-demo' && nextProviders[fallback]) {
    nextProviders[fallback] = { ...nextProviders[fallback], enabled: true }
  }

  const nextRouting = { ...current.routing }
  for (const cap of CORE_ROUTING_CAPABILITIES) {
    const prev = nextRouting[cap] || { capability: cap, primary, fallback }
    nextRouting[cap] = {
      ...prev,
      primary,
      fallback,
      ...(cap === 'agent_chat'
        ? {
            modelOverride: resolvedModel,
            reasoningEffort: resolvedEffort
          }
        : {})
    }
  }

  return {
    ...current,
    providers: nextProviders,
    routing: nextRouting
  }
}

const MiniComposerPlayground: React.FC = () => {
  const [value, setValue] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)

  const showSlashMenu = value.startsWith('/') && !value.includes(' ')
  const filtered = showSlashMenu
    ? SLASH_COMMANDS.filter((c) => c.cmd.startsWith(value.toLowerCase()))
    : []

  const chooseCommand = (cmd: string) => {
    setPicked(cmd)
    setValue(`${cmd} `)
    setActiveIndex(0)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11.5px] text-zinc-500 dark:text-zinc-400">
        <span>试一下：在下方输入 <code className="font-mono text-zinc-700 dark:text-zinc-300">/</code> 唤出快捷指令</span>
        {picked && (
          <span className="ae-chip-in inline-flex items-center gap-1 rounded-full bg-[#225d4e]/10 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-[#225d4e] dark:text-emerald-300">
            <Check className="w-3 h-3" />
            已触发 {picked}
          </span>
        )}
      </div>

      <div className="relative">
        {showSlashMenu && filtered.length > 0 && (
          <div
            role="listbox"
            aria-label="快捷指令预览"
            className="ae-popover-up absolute left-0 right-0 bottom-full mb-2 z-20 rounded-xl border border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] p-1 shadow-[0_8px_28px_rgba(0,0,0,0.1)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
          >
            {filtered.map((item, idx) => (
              <button
                key={item.cmd}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                onClick={() => chooseCommand(item.cmd)}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`w-full px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left text-[12.5px] transition-colors ${
                  idx === activeIndex
                    ? 'bg-[#225d4e]/[0.09] dark:bg-emerald-500/15 text-[#225d4e] dark:text-emerald-300'
                    : 'text-zinc-800 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <code className="font-mono font-medium">{item.cmd}</code>
                <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">{item.desc}</span>
              </button>
            ))}
          </div>
        )}

        <div className="ae-composer rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] px-3 py-2.5 flex items-center gap-2">
          <input
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setActiveIndex(0)
              if (!e.target.value) setPicked(null)
            }}
            onKeyDown={(e) => {
              if (!showSlashMenu || filtered.length === 0) return
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIndex((i) => (i + 1) % filtered.length)
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length)
              } else if (e.key === 'Enter') {
                e.preventDefault()
                chooseCommand(filtered[activeIndex].cmd)
              }
            }}
            placeholder="输入 / 试试 /brief、/strategy 或 /execution…"
            aria-label="体验快捷指令输入框"
            className="flex-1 min-w-0 bg-transparent text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setValue('/')
              setActiveIndex(0)
            }}
            className="ae-press shrink-0 px-2 py-1 rounded-md text-[11px] font-mono bg-black/[0.045] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
          >
            输入 /
          </button>
        </div>
      </div>
    </div>
  )
}

export const OnboardingView: React.FC = () => {
  const {
    platform,
    settings,
    detections,
    isDetectingProviders,
    onboardingDevMode,
    projects,
    refreshDetections,
    updateSettings,
    completeOnboarding,
    replaySplash
  } = useWorkspaceStore()

  const reduced = useReducedMotion()
  const [step, setStep] = useState(0)
  const [stepDirection, setStepDirection] = useState<1 | -1>(1)
  const [selectedModuleId, setSelectedModuleId] = useState<string>(CORE_MODULES[0].id)
  const [draft, setDraft] = useState<AISettings | null>(() =>
    settings ? structuredClone(settings) : null
  )
  const [primaryProvider, setPrimaryProvider] = useState<AIProviderKind>('builtin-demo')
  const [hasManuallyPickedProvider, setHasManuallyPickedProvider] = useState(false)
  const [hasScannedInWizard, setHasScannedInWizard] = useState(false)
  const [localScanning, setLocalScanning] = useState(false)
  const [startDestination, setStartDestination] = useState<'agent' | 'sample-project'>('agent')
  const [isCompleting, setIsCompleting] = useState(false)
  const [finishingFill, setFinishingFill] = useState(0)

  const autoAppliedRef = useRef(false)
  const modKey = modKeyLabel(platform)

  // Shared horizontal sliding bar for Step 0 module tabs
  const moduleStripRef = useRef<HTMLDivElement>(null)
  const moduleBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const hasMeasuredModuleBar = useRef(false)
  const [moduleBar, setModuleBar] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false
  })

  const goToStep = useCallback((nextStep: number) => {
    setStep((curr) => {
      if (nextStep === curr) return curr
      setStepDirection(nextStep > curr ? 1 : -1)
      return Math.max(0, Math.min(STEP_LABELS.length - 1, nextStep))
    })
  }, [])

  const measureModuleBar = useCallback(() => {
    const btn = moduleBtnRefs.current[selectedModuleId]
    if (!btn) return
    const left = btn.offsetLeft
    const width = btn.offsetWidth
    if (width <= 0) return
    setModuleBar((prev) => {
      if (prev.left === left && prev.width === width && prev.ready) return prev
      return { left, width, ready: true }
    })
  }, [selectedModuleId])

  useLayoutEffect(() => {
    if (step !== 0) return
    measureModuleBar()
    const raf = requestAnimationFrame(() => {
      hasMeasuredModuleBar.current = true
    })
    return () => cancelAnimationFrame(raf)
  }, [step, measureModuleBar])

  useLayoutEffect(() => {
    const el = moduleStripRef.current
    if (!el || step !== 0 || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measureModuleBar())
    ro.observe(el)
    return () => ro.disconnect()
  }, [step, measureModuleBar])

  useEffect(() => {
    if (!draft && settings) {
      setDraft(structuredClone(settings))
    }
  }, [draft, settings])

  // Auto-select the current working provider or highest-priority detected local agent
  useEffect(() => {
    if (!draft || detections.length === 0 || hasManuallyPickedProvider || autoAppliedRef.current) {
      return
    }
    const existingPrimary = draft.routing.agent_chat?.primary
    const isExistingReady =
      existingPrimary &&
      existingPrimary !== 'builtin-demo' &&
      (detections.some((d) => d.kind === existingPrimary && d.available) ||
        Boolean(draft.providers[existingPrimary]?.apiKey?.trim()))

    const availableLocal = LOCAL_PRIORITY.find((kind) =>
      detections.some((d) => d.kind === kind && d.available)
    )
    const configuredApi = (['api-openai-compat', 'api-anthropic', 'api-gemini'] as AIProviderKind[]).find(
      (kind) => Boolean(draft.providers[kind]?.apiKey?.trim())
    )
    const recommended: AIProviderKind =
      (isExistingReady ? existingPrimary : undefined) ||
      availableLocal ||
      configuredApi ||
      'builtin-demo'

    autoAppliedRef.current = true
    setPrimaryProvider(recommended)
    setHasScannedInWizard(true)
    if (recommended !== 'builtin-demo') {
      setDraft((prev) => (prev ? applyPrimaryToSettings(prev, recommended, detections) : prev))
    }
  }, [detections, draft, hasManuallyPickedProvider])

  const handleScan = useCallback(async () => {
    setLocalScanning(true)
    try {
      const fresh = await refreshDetections({ silent: true })
      setHasScannedInWizard(true)
      if (!hasManuallyPickedProvider) {
        const availableLocal = LOCAL_PRIORITY.find((kind) =>
          fresh.some((d) => d.kind === kind && d.available)
        )
        if (availableLocal) {
          setPrimaryProvider(availableLocal)
          setDraft((prev) => (prev ? applyPrimaryToSettings(prev, availableLocal, fresh) : prev))
        }
      }
    } finally {
      setLocalScanning(false)
    }
  }, [hasManuallyPickedProvider, refreshDetections])

  useEffect(() => {
    if (step === 2 && !hasScannedInWizard && !isDetectingProviders && detections.length === 0) {
      void handleScan()
    }
  }, [step, hasScannedInWizard, isDetectingProviders, detections.length, handleScan])

  const activeModule = useMemo(
    () => CORE_MODULES.find((m) => m.id === selectedModuleId) || CORE_MODULES[0],
    [selectedModuleId]
  )

  const handleSelectPrimary = (
    kind: AIProviderKind,
    modelId?: string,
    opts?: { baseDraft?: AISettings; persist?: boolean }
  ): void => {
    setHasManuallyPickedProvider(true)
    setPrimaryProvider(kind)
    setDraft((prev) => {
      const source = opts?.baseDraft ?? prev
      if (!source) return prev
      const next = applyPrimaryToSettings(source, kind, detections, modelId)
      if (opts?.persist) {
        void updateSettings(next, { silent: true })
      }
      return next
    })
  }

  const handleSelectModel = (modelId: string): void => {
    setDraft((prev) => {
      if (!prev) return prev
      const det = detections.find((d) => d.kind === primaryProvider)
      const matched = (det?.models || PROVIDER_MODEL_CATALOG[primaryProvider]?.models || []).find(
        (m) => m.id === modelId
      )
      return {
        ...prev,
        routing: {
          ...prev.routing,
          agent_chat: {
            ...prev.routing.agent_chat,
            modelOverride: modelId,
            reasoningEffort: matched?.defaultEffort || prev.routing.agent_chat.reasoningEffort
          }
        }
      }
    })
  }

  const handlePersistDraft = async (next: AISettings): Promise<void> => {
    setDraft(next)
    await updateSettings(next, { silent: true })
  }

  const handleThemeChange = (theme: AISettings['theme']): void => {
    if (!draft || theme === draft.theme) return
    const next = { ...draft, theme }
    const applyDomTheme = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      const isDark = theme === 'dark' || (theme === 'system' && prefersDark)
      document.documentElement.classList.toggle('dark', isDark)
      setDraft(next)
    }
    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => unknown
    }
    if (!reduced && typeof docWithVT.startViewTransition === 'function') {
      try {
        docWithVT.startViewTransition(applyDomTheme)
      } catch {
        applyDomTheme()
      }
    } else {
      applyDomTheme()
    }
    void updateSettings(next, { silent: true })
  }

  const handleFinish = async (destination: 'agent' | 'sample-project' = startDestination): Promise<void> => {
    if (!draft || isCompleting) return
    setIsCompleting(true)
    try {
      if (!reduced) {
        for (let i = 1; i <= STEP_LABELS.length; i += 1) {
          setFinishingFill(i)
          await new Promise((resolve) => window.setTimeout(resolve, 40))
        }
        await new Promise((resolve) => window.setTimeout(resolve, 140))
      }
      await completeOnboarding(draft, destination)
    } finally {
      setIsCompleting(false)
    }
  }

  const handleSkip = async (): Promise<void> => {
    if (!draft || isCompleting) return
    setIsCompleting(true)
    try {
      await completeOnboarding(draft, 'agent')
    } finally {
      setIsCompleting(false)
    }
  }

  if (!draft) return null

  const isScanning = localScanning || isDetectingProviders
  const fallbackKind = draft.routing.agent_chat?.fallback || 'builtin-demo'
  const sampleProject = projects[0] || null

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F7F7F5] dark:bg-[#111214] text-zinc-900 dark:text-zinc-100 select-none">
      {/* Fixed macOS/Windows Titlebar Header */}
      <header
        className={`h-11 shrink-0 pr-4 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/85 dark:bg-[#141518]/92 flex items-center justify-between gap-4 app-drag ${
          platform === 'darwin' ? 'pl-[80px]' : 'pl-4'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <BrandMark className="w-[18px] h-[18px]" />
            <span className="text-[13px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              AE Studio
            </span>
          </div>

          <span className="h-3.5 w-px bg-black/[0.1] dark:bg-white/[0.12] shrink-0" />

          {/* Indicator 1 of 2: Minimal Step Breadcrumb Navigation */}
          <nav aria-label="新手引导步骤" className="app-no-drag hidden sm:flex items-center gap-1">
            {STEP_LABELS.map((label, idx) => {
              const isCurrent = idx === step
              const isDone = idx < step
              return (
                <button
                  key={label}
                  type="button"
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => goToStep(idx)}
                  className={`ae-press px-2 py-1 rounded-md text-[11.5px] inline-flex items-center gap-1.5 transition-colors ${
                    isCurrent
                      ? 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-900 dark:text-zinc-100 font-medium'
                      : isDone
                        ? 'text-[#225d4e] dark:text-emerald-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="font-mono text-[10.5px] tabular-nums opacity-75">
                    0{idx + 1}
                  </span>
                  <span>{label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 app-no-drag shrink-0">
          {onboardingDevMode && (
            <>
              <span className="px-2 py-0.5 rounded border border-[#225d4e]/30 dark:border-emerald-400/30 bg-[#225d4e]/[0.07] dark:bg-emerald-400/10 text-[10.5px] font-mono text-[#225d4e] dark:text-emerald-300">
                DEV · 已忽略本地数据
              </span>
              <button
                type="button"
                onClick={replaySplash}
                title="重播启动开屏动画"
                className="ae-press h-7 px-2 rounded-md text-[11.5px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重播开屏</span>
              </button>
            </>
          )}

          <button
            type="button"
            disabled={isCompleting}
            onClick={() => void handleSkip()}
            className="ae-press h-7 px-2.5 rounded-md text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            跳过引导
          </button>
        </div>
      </header>

      {/* Main Scrollable Viewport (Breathing room >= 35%) */}
      <main className="flex-1 min-h-0 overflow-y-auto px-6 py-8 flex flex-col">
        <div
          key={step}
          style={
            {
              '--ae-enter-x': `${stepDirection * 16}px`,
              '--ae-enter-y': '0px'
            } as React.CSSProperties
          }
          className={`w-full max-w-[780px] mx-auto my-auto ae-enter transition-opacity duration-160 ${
            finishingFill >= STEP_LABELS.length ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {/* STEP 0: 核心能力 */}
          {step === 0 && (
            <div className="space-y-8">
              <div className="space-y-2.5">
                <div className="text-[11.5px] font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
                  快闪 · 路演 · 小型展会
                </div>
                <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-zinc-900 dark:text-zinc-100">
                  从 Brief 到报价，收束在一张工作台
                </h1>
              </div>

              {/* Frameless Hairline 4-Stage Workflow Strip with Shared Sliding Top Indicator */}
              <div>
                <div
                  ref={moduleStripRef}
                  className="relative grid grid-cols-2 sm:grid-cols-4 border-t border-black/[0.08] dark:border-white/[0.09] divide-y sm:divide-y-0 sm:divide-x divide-black/[0.06] dark:divide-white/[0.07]"
                >
                  {moduleBar.ready && (
                    <span
                      aria-hidden="true"
                      style={{
                        transform: `translate3d(${moduleBar.left}px, 0, 0)`,
                        width: `${moduleBar.width}px`,
                        transition: hasMeasuredModuleBar.current
                          ? 'transform var(--dur-move) var(--ease-move), width var(--dur-move) var(--ease-move)'
                          : 'none'
                      }}
                      className="pointer-events-none absolute -top-px left-0 z-10 h-[2px] bg-[#225d4e] dark:bg-[#4ab394]"
                    />
                  )}
                  {CORE_MODULES.map((mod) => {
                    const Icon = mod.icon
                    const active = mod.id === activeModule.id
                    return (
                      <button
                        key={mod.id}
                        ref={(el) => {
                          moduleBtnRefs.current[mod.id] = el
                        }}
                        type="button"
                        onClick={() => setSelectedModuleId(mod.id)}
                        className={`px-3.5 py-4 text-left transition-colors relative ${
                          active
                            ? 'bg-[#225d4e]/[0.045] dark:bg-emerald-400/[0.06]'
                            : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.025]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2.5">
                          <Icon
                            className={`w-4 h-4 ${
                              active
                                ? 'text-[#225d4e] dark:text-emerald-400'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          />
                          <span className="text-[10.5px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                            {mod.index}
                          </span>
                        </div>
                        <div
                          className={`text-[13px] font-medium ${
                            active
                              ? 'text-zinc-900 dark:text-zinc-100'
                              : 'text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {mod.title}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate">
                          {mod.shortDesc}
                        </div>
                      </button>
                    )
                  })}
                </div>

                {/* Selected Stage Concrete Detail */}
                <div
                  key={activeModule.id}
                  style={{ '--ae-enter-x': '0px', '--ae-enter-y': '4px' } as React.CSSProperties}
                  className="ae-enter px-1 py-4 border-t border-b border-black/[0.07] dark:border-white/[0.08] space-y-2.5"
                >
                  <p className="text-[13px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {activeModule.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                    {activeModule.outputs.map((output) => (
                      <span key={output} className="inline-flex items-center gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-[#225d4e] dark:bg-emerald-400" />
                        <span>{output}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Foundational Context Pillars (<= 24 chars each) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
                <div className="flex items-start gap-3">
                  <Building2 className="w-4 h-4 text-[#225d4e] dark:text-emerald-400 mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                      客户大脑
                    </div>
                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      沉淀调性、决策人偏好与红线，分析时自动带入。
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Bookmark className="w-4 h-4 text-[#225d4e] dark:text-emerald-400 mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                      <span>灵感资产库与本地优先</span>
                      <HardDrive className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    </div>
                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      归档案例与文档，方案和报价全部留在本地。
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: 使用指引 */}
          {step === 1 && (
            <div className="space-y-7">
              <div className="space-y-2">
                <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
                  三步上手日常工作流
                </h2>
                <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                  从首页对话直接起手，随时切入三阶段工作台深化细节。
                </p>
              </div>

              {/* Interactive Mini Composer Playground */}
              <MiniComposerPlayground />

              {/* 3-Step Hairline Guide List */}
              <div className="border-y border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                <div className="py-3.5 flex items-start gap-4">
                  <span className="w-6 h-6 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#17181B] flex items-center justify-center text-[11px] font-mono tabular-nums text-[#225d4e] dark:text-emerald-400 shrink-0 mt-0.5">
                    01
                  </span>
                  <div className="space-y-1 min-w-0">
                    <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                      粘贴 Brief 或拖入附件
                    </div>
                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                      支持微信文本、PDF / Word / PPT / 截图，自动建项并拆解。
                    </p>
                  </div>
                </div>

                <div className="py-3.5 flex items-start gap-4">
                  <span className="w-6 h-6 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#17181B] flex items-center justify-center text-[11px] font-mono tabular-nums text-[#225d4e] dark:text-emerald-400 shrink-0 mt-0.5">
                    02
                  </span>
                  <div className="space-y-1 min-w-0">
                    <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                      进入三阶段工作台深化导出
                    </div>
                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                      对齐追问、扩写导图、关联参考图，导出 <code className="font-mono text-zinc-700 dark:text-zinc-300">.pptx</code> 与 <code className="font-mono text-zinc-700 dark:text-zinc-300">.xlsx</code>。
                    </p>
                  </div>
                </div>

                <div className="py-3.5 flex items-start gap-4">
                  <span className="w-6 h-6 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#17181B] flex items-center justify-center text-[11px] font-mono tabular-nums text-[#225d4e] dark:text-emerald-400 shrink-0 mt-0.5">
                    03
                  </span>
                  <div className="space-y-1 min-w-0">
                    <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                      按 {modKey}I 唤出右侧协作者
                    </div>
                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                      不离当前页随时核价、压降预算或拟定客户回复话术。
                    </p>
                  </div>
                </div>
              </div>

              {/* Compact Keyboard Shortcuts Strip */}
              <div className="space-y-2.5">
                <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">常用快捷键</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 text-[12px]">
                  {[
                    { keys: `${modKey}0`, label: '返回 Agent 对话' },
                    { keys: `${modKey}K`, label: '全局命令面板' },
                    { keys: `${modKey}N`, label: '新建活动项目' },
                    { keys: `${modKey}I`, label: '切换右侧协作者' },
                    { keys: `${modKey}\\`, label: '折叠侧边栏' },
                    { keys: `${modKey}1 / 2 / 3`, label: '切换项目三阶段' }
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="flex items-center justify-between py-1 border-b border-black/[0.05] dark:border-white/[0.06]"
                    >
                      <span className="text-zinc-600 dark:text-zinc-400">{s.label}</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-[10.5px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                        {s.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: 扫描并配置本机 AI Agent */}
          {step === 2 && (
            <AgentScanStep
              draft={draft}
              detections={detections}
              isScanning={isScanning}
              hasScanned={hasScannedInWizard || detections.length > 0}
              primaryProvider={primaryProvider}
              modKey={modKey}
              onScan={handleScan}
              onChangeDraft={setDraft}
              onPersistDraft={handlePersistDraft}
              onSelectPrimary={handleSelectPrimary}
              onSelectModel={handleSelectModel}
            />
          )}

          {/* STEP 3: 准备就绪 */}
          {step === 3 && (
            <div className="space-y-7 max-w-[660px] mx-auto">
              <div className="space-y-2">
                <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
                  确认配置并进入工作台
                </h2>
                <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                  所有设置之后都可以在「设置 ({modKey},)」中随时调整。
                </p>
              </div>

              {/* Summary Hairline Rows */}
              <div className="border-y border-black/[0.08] dark:border-white/[0.09] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-zinc-500 dark:text-zinc-400">首选 AI 引擎</span>
                  <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                    <ProviderLogo kind={primaryProvider} className="w-4 h-4 shrink-0" />
                    <span>{PROVIDER_DISPLAY_NAMES[primaryProvider]}</span>
                    {primaryProvider !== 'builtin-demo' && draft.routing.agent_chat?.modelOverride && (
                      <span className="text-[11.5px] font-mono text-zinc-500 dark:text-zinc-400 font-normal">
                        · {draft.routing.agent_chat.modelOverride}
                      </span>
                    )}
                  </div>
                </div>

                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-zinc-500 dark:text-zinc-400">自动降级通道</span>
                  <div className="flex items-center gap-2 text-[12.5px] text-zinc-700 dark:text-zinc-300">
                    <ProviderLogo kind={fallbackKind} mono className="w-3.5 h-3.5 opacity-70" />
                    <span>{PROVIDER_DISPLAY_NAMES[fallbackKind]}</span>
                  </div>
                </div>

                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-zinc-500 dark:text-zinc-400">界面外观</span>
                  <SegmentedControl
                    size="sm"
                    semantics="radio"
                    ariaLabel="界面外观"
                    value={draft.theme}
                    onChange={handleThemeChange}
                    options={[
                      { value: 'system', label: '跟随系统', icon: <Monitor className="w-3.5 h-3.5" /> },
                      { value: 'light', label: '浅色', icon: <Sun className="w-3.5 h-3.5" /> },
                      { value: 'dark', label: '深色', icon: <Moon className="w-3.5 h-3.5" /> }
                    ]}
                  />
                </div>
              </div>

              {/* Start Destination Choice (Hairline Radio Rows — Zero Card Bloat) */}
              <div className="space-y-2">
                <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                  进入后首先打开
                </div>
                <div
                  role="radiogroup"
                  aria-label="进入后首先打开"
                  className="border-y border-black/[0.08] dark:border-white/[0.09] divide-y divide-black/[0.06] dark:divide-white/[0.07]"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={startDestination === 'agent'}
                    onClick={() => setStartDestination('agent')}
                    className={`ae-press w-full py-3.5 px-3 flex items-center justify-between gap-4 text-left transition-colors ${
                      startDestination === 'agent'
                        ? 'bg-[#225d4e]/[0.05] dark:bg-emerald-500/[0.07]'
                        : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          startDestination === 'agent'
                            ? 'border-[#225d4e] dark:border-emerald-400'
                            : 'border-zinc-400/70 dark:border-zinc-500'
                        }`}
                      >
                        {startDestination === 'agent' && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400 ae-check-pop" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                          Agent 对话工作台
                        </div>
                        <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                          直接粘贴 Brief、拖入文档或自由提问
                        </p>
                      </div>
                    </div>
                  </button>

                  {sampleProject && (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={startDestination === 'sample-project'}
                      onClick={() => setStartDestination('sample-project')}
                      className={`ae-press w-full py-3.5 px-3 flex items-center justify-between gap-4 text-left transition-colors ${
                        startDestination === 'sample-project'
                          ? 'bg-[#225d4e]/[0.05] dark:bg-emerald-500/[0.07]'
                          : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            startDestination === 'sample-project'
                              ? 'border-[#225d4e] dark:border-emerald-400'
                              : 'border-zinc-400/70 dark:border-zinc-500'
                          }`}
                        >
                          {startDestination === 'sample-project' && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400 ae-check-pop" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                            浏览内置示例项目
                          </div>
                          <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate">
                            查看「{sampleProject.name}」完整全链路样例
                          </p>
                        </div>
                      </div>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Fixed Bottom Action Bar (Indicator 2 of 2: Progress Pills + Single Primary CTA) */}
      <footer className="h-14 shrink-0 px-6 border-t border-black/[0.07] dark:border-white/[0.08] bg-white/85 dark:bg-[#141518]/92 flex items-center justify-between gap-4">
        <div
          className={`flex items-center transition-all duration-200 ${
            finishingFill >= STEP_LABELS.length ? 'gap-0' : 'gap-1.5'
          }`}
          aria-hidden="true"
        >
          {STEP_LABELS.map((label, idx) => {
            const filledByFinish = idx < finishingFill
            const isCurrent = idx === step && finishingFill === 0
            const isDone = idx < step || filledByFinish
            return (
              <span
                key={label}
                className={`h-1 rounded-full transition-all duration-200 ${
                  filledByFinish
                    ? 'w-5 bg-[#225d4e] dark:bg-[#4ab394]'
                    : isCurrent
                      ? 'w-5 bg-[#225d4e] dark:bg-[#4ab394]'
                      : isDone
                        ? 'w-2.5 bg-[#225d4e]/55 dark:bg-[#4ab394]/55'
                        : 'w-2 bg-black/[0.12] dark:bg-white/[0.14]'
                }`}
              />
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              disabled={isCompleting}
              onClick={() => goToStep(step - 1)}
              className="ae-press h-8 px-3 rounded-lg text-[12.5px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>上一步</span>
            </button>
          )}

          {step < STEP_LABELS.length - 1 ? (
            <button
              type="button"
              onClick={() => goToStep(step + 1)}
              className="ae-btn-primary h-8 px-4 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5"
            >
              <span>下一步</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isCompleting}
              onClick={() => void handleFinish()}
              className="ae-btn-primary h-8 px-4 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <span>开始使用</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}
