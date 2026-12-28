import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  X
} from 'lucide-react'
import { PROVIDER_MODEL_CATALOG } from '@shared/presets'
import type {
  AIProviderKind,
  AISettings,
  ProviderDetectionResult,
  ProviderTestResult
} from '@shared/types'
import { useCountUp, useReducedMotion } from '../../components/ui/motion'
import { ProviderLogo } from '../../components/ui/ProviderLogo'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'

const LOCAL_AGENT_KINDS: AIProviderKind[] = [
  'local-antigravity',
  'local-codex',
  'local-claude-code',
  'local-kimi-code'
]

const API_CHANNEL_KINDS: Array<{ kind: AIProviderKind; label: string; placeholderUrl: string; placeholderModel: string }> = [
  {
    kind: 'api-openai-compat',
    label: 'OpenAI 兼容 API',
    placeholderUrl: 'https://api.openai.com/v1',
    placeholderModel: 'gpt-6.2-sol'
  },
  {
    kind: 'api-anthropic',
    label: 'Anthropic Claude API',
    placeholderUrl: 'https://api.anthropic.com',
    placeholderModel: 'claude-sonnet-4.6'
  },
  {
    kind: 'api-gemini',
    label: 'Google Gemini API',
    placeholderUrl: 'https://generativelanguage.googleapis.com',
    placeholderModel: 'gemini-4-pro'
  }
]

const LOCAL_FALLBACK_LABELS: Record<string, string> = {
  'local-antigravity': 'Google Antigravity',
  'local-codex': 'OpenAI Codex',
  'local-claude-code': 'Claude Code',
  'local-kimi-code': 'Kimi Code'
}

interface AgentScanStepProps {
  draft: AISettings
  detections: ProviderDetectionResult[]
  isScanning: boolean
  hasScanned: boolean
  primaryProvider: AIProviderKind
  modKey: string
  onScan: () => Promise<void>
  onChangeDraft: (next: AISettings) => void
  onPersistDraft: (next: AISettings) => Promise<void>
  onSelectPrimary: (
    kind: AIProviderKind,
    modelId?: string,
    opts?: { baseDraft?: AISettings; persist?: boolean }
  ) => void
  onSelectModel: (modelId: string) => void
}

export const AgentScanStep: React.FC<AgentScanStepProps> = ({
  draft,
  detections,
  isScanning,
  hasScanned,
  primaryProvider,
  modKey,
  onScan,
  onChangeDraft,
  onPersistDraft,
  onSelectPrimary,
  onSelectModel
}) => {
  const reduced = useReducedMotion()
  const [testingKind, setTestingKind] = useState<AIProviderKind | null>(null)
  const [testResults, setTestResults] = useState<
    Partial<Record<AIProviderKind, ProviderTestResult>>
  >({})
  const [editingLocalKind, setEditingLocalKind] = useState<AIProviderKind | null>(null)
  const [apiDrawerOpen, setApiDrawerOpen] = useState(false)
  const [activeApiKind, setActiveApiKind] = useState<AIProviderKind>('api-openai-compat')
  const [spinNonce, setSpinNonce] = useState(0)
  const [revealedCount, setRevealedCount] = useState<number>(
    hasScanned && !isScanning ? LOCAL_AGENT_KINDS.length : 0
  )
  const [pingRows, setPingRows] = useState<Partial<Record<AIProviderKind, number>>>({})
  const wasScanningRef = useRef(isScanning)
  const revealTimersRef = useRef<number[]>([])

  // Shared vertical sliding indicator for selected primary engine row
  const listRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const hasMeasuredBarOnce = useRef(false)
  const [bar, setBar] = useState<{ top: number; height: number; visible: boolean }>({
    top: 0,
    height: 0,
    visible: false
  })

  const localRows = useMemo(() => {
    return LOCAL_AGENT_KINDS.map((kind) => {
      const det = detections.find((d) => d.kind === kind)
      return {
        kind,
        label: det?.label.replace(/\s*[（(].*[）)]$/, '') || LOCAL_FALLBACK_LABELS[kind] || kind,
        det
      }
    })
  }, [detections])

  const availableLocalCount = localRows.filter((r) => r.det?.available).length
  const animatedAvailableCount = Math.round(
    useCountUp(isScanning ? 0 : availableLocalCount, 280)
  )

  // Staggered rhythmic reveal (90ms per row, max 270ms <= 400ms) when scan finishes
  useEffect(() => {
    for (const t of revealTimersRef.current) window.clearTimeout(t)
    revealTimersRef.current = []

    const justFinished = wasScanningRef.current && !isScanning
    wasScanningRef.current = isScanning

    if (isScanning) {
      setRevealedCount(0)
      return
    }

    if (reduced || (!justFinished && revealedCount === LOCAL_AGENT_KINDS.length)) {
      setRevealedCount(LOCAL_AGENT_KINDS.length)
      return
    }

    // Orchestrate real results in 90ms increments (0, 90, 180, 270ms)
    setRevealedCount(0)
    LOCAL_AGENT_KINDS.forEach((kind, idx) => {
      const timer = window.setTimeout(() => {
        setRevealedCount(idx + 1)
        const det = detections.find((d) => d.kind === kind)
        if (det?.available) {
          setPingRows((prev) => ({ ...prev, [kind]: (prev[kind] ?? 0) + 1 }))
        }
      }, idx * 90)
      revealTimersRef.current.push(timer)
    })

    return () => {
      for (const t of revealTimersRef.current) window.clearTimeout(t)
      revealTimersRef.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isScanning, reduced, detections])

  const measureBar = useCallback(() => {
    const rowEl = rowRefs.current[primaryProvider]
    if (!rowEl || !LOCAL_AGENT_KINDS.includes(primaryProvider)) {
      setBar((prev) => (prev.visible ? { ...prev, visible: false } : prev))
      return
    }
    const top = rowEl.offsetTop
    const height = rowEl.offsetHeight
    setBar((prev) => {
      if (prev.top === top && prev.height === height && prev.visible) return prev
      return { top, height, visible: true }
    })
  }, [primaryProvider])

  useLayoutEffect(() => {
    measureBar()
    const raf = requestAnimationFrame(() => {
      hasMeasuredBarOnce.current = true
    })
    return () => cancelAnimationFrame(raf)
  }, [measureBar, localRows, revealedCount])

  useLayoutEffect(() => {
    const container = listRef.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measureBar())
    ro.observe(container)
    return () => ro.disconnect()
  }, [measureBar])

  const configuredApis = API_CHANNEL_KINDS.filter((api) =>
    Boolean(draft.providers[api.kind]?.apiKey?.trim())
  )

  const primaryDetection = detections.find((d) => d.kind === primaryProvider)
  const primaryModels = useMemo(() => {
    if (primaryDetection?.models && primaryDetection.models.length > 0) {
      return primaryDetection.models
    }
    return PROVIDER_MODEL_CATALOG[primaryProvider]?.models || []
  }, [primaryDetection, primaryProvider])

  const selectedModelId =
    draft.routing.agent_chat?.modelOverride ||
    primaryDetection?.defaultModel ||
    primaryModels[0]?.id ||
    ''

  const patchProvider = (
    kind: AIProviderKind,
    patch: Partial<AISettings['providers'][AIProviderKind]>
  ): AISettings => {
    const next: AISettings = {
      ...draft,
      providers: {
        ...draft.providers,
        [kind]: {
          ...draft.providers[kind],
          ...patch
        }
      }
    }
    onChangeDraft(next)
    return next
  }

  const handleTest = async (kind: AIProviderKind, latestDraft?: AISettings): Promise<void> => {
    setTestingKind(kind)
    try {
      await onPersistDraft(latestDraft ?? draft)
      const res = await window.aeStudio.testProvider(kind)
      setTestResults((prev) => ({ ...prev, [kind]: res }))
      if (res.ok) {
        setPingRows((prev) => ({ ...prev, [kind]: (prev[kind] ?? 0) + 1 }))
      }
    } finally {
      setTestingKind(null)
    }
  }

  const editingLocalDet = editingLocalKind
    ? detections.find((d) => d.kind === editingLocalKind) || null
    : null
  const editingLocalCfg = editingLocalKind ? draft.providers[editingLocalKind] : null

  const activeApiMeta =
    API_CHANNEL_KINDS.find((a) => a.kind === activeApiKind) || API_CHANNEL_KINDS[0]
  const activeApiCfg = draft.providers[activeApiKind]

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
            扫描并配置本地 AI Agent
          </h2>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400" aria-live="polite">
            {isScanning
              ? '正在扫描本机已安装的 CLI 与协议通道…'
              : availableLocalCount > 0
                ? `已发现 ${availableLocalCount} 个可用本机 Agent，可直接复用既有订阅与工具能力。`
                : '暂未检测到本机 Agent，可指定可执行文件路径、配置 API，或先用离线推演体验。'}
          </p>
        </div>

        <button
          type="button"
          disabled={isScanning}
          onClick={() => {
            setSpinNonce((n) => n + 1)
            void onScan()
          }}
          className="ae-press ae-btn-secondary h-8 px-3 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/45 text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
        >
          <RefreshCw
            key={spinNonce}
            className={`w-3.5 h-3.5 ${spinNonce > 0 ? 'ae-spin-once' : ''}`}
          />
          <span>{isScanning ? '扫描中' : '重新扫描'}</span>
        </button>
      </div>

      {/* Local Agent Hairline Table (Single clean border) */}
      <div className="relative border border-black/[0.08] dark:border-white/[0.09] bg-white/75 dark:bg-[#17181B]/80 rounded-xl overflow-hidden">
        {/* Live 1.5px scanning sweep bar */}
        <div className="h-[1.5px] w-full bg-transparent overflow-hidden">
          {isScanning && (
            <div className="h-full w-2/5 bg-[#225d4e] dark:bg-[#4ab394] ae-animate-sweep" />
          )}
        </div>

        <div className="px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between text-[11.5px] text-zinc-500 dark:text-zinc-400">
          <span>本机 AI Agent（优先接入）</span>
          <span className="font-mono tabular-nums" aria-live="polite">
            {isScanning ? '探测中…' : `${animatedAvailableCount} / ${LOCAL_AGENT_KINDS.length} 可用`}
          </span>
        </div>

        <div
          ref={listRef}
          role="radiogroup"
          aria-label="选择首选本地 AI Agent"
          className="relative divide-y divide-black/[0.06] dark:divide-white/[0.07]"
        >
          {/* Shared gliding 2px pine-green vertical indicator */}
          {bar.visible && (
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(0, ${bar.top}px, 0)`,
                height: `${bar.height}px`,
                transition: hasMeasuredBarOnce.current
                  ? 'transform var(--dur-move) var(--ease-move), height var(--dur-move) var(--ease-move)'
                  : 'none'
              }}
              className="pointer-events-none absolute left-0 top-0 z-10 w-[2px] bg-[#225d4e] dark:bg-[#4ab394]"
            />
          )}

          {localRows.map(({ kind, label, det }, idx) => {
            const revealed = !isScanning && (reduced || idx < revealedCount || !hasScanned)
            const available = revealed && Boolean(det?.available)
            const showSkeleton = isScanning || !revealed
            const isPrimary = primaryProvider === kind
            const tr = testResults[kind]
            const modelCount = det?.models?.length ?? 0
            const pingKey = pingRows[kind] ?? 0
            const justRevealedAvailable = available && pingKey > 0

            return (
              <div
                key={kind}
                ref={(el) => {
                  rowRefs.current[kind] = el
                }}
                className={`px-4 py-3 flex items-center justify-between gap-4 transition-colors duration-200 ${
                  isPrimary
                    ? 'bg-[#225d4e]/[0.045] dark:bg-emerald-500/[0.07]'
                    : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.025]'
                } ${justRevealedAvailable ? 'ae-row-flash' : ''}`}
              >
                {/* Field 1: Brand Logo + Agent Name + Concise Status */}
                <div className="min-w-0 flex items-center gap-3">
                  <ProviderLogo
                    kind={kind}
                    mono={!available}
                    className={`w-4 h-4 shrink-0 transition-opacity duration-200 ${
                      available ? '' : 'opacity-40'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {label}
                      </span>
                      <span className="relative inline-flex h-2 w-2 shrink-0 items-center justify-center">
                        {pingKey > 0 && available && (
                          <span
                            key={`ping-${pingKey}`}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full bg-emerald-500/45 ae-ping-once"
                          />
                        )}
                        <span
                          className={`h-1.5 w-1.5 rounded-full transition-colors duration-200 ${
                            showSkeleton
                              ? 'bg-zinc-400 dark:bg-zinc-500'
                              : available
                                ? 'bg-emerald-500'
                                : 'bg-zinc-300 dark:bg-zinc-600'
                          }`}
                        />
                      </span>
                    </div>
                    <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums transition-opacity duration-200">
                      {showSkeleton
                        ? '探测中…'
                        : available
                          ? [
                              det?.version || '已检测到 CLI',
                              modelCount > 0 ? `${modelCount} 个模型` : null
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : '未检测到本机安装'}
                    </div>
                  </div>
                </div>

                {/* Field 2 & 3: Test Result / Primary Radio / Config Trigger */}
                <div className="flex items-center gap-2 shrink-0 text-[12px]">
                  {tr && (
                    <span
                      title={tr.message}
                      className={`inline-flex items-center gap-1 text-[11.5px] tabular-nums mr-1 ${
                        tr.ok
                          ? 'text-[#225d4e] dark:text-emerald-300'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tr.ok ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                      <span>{tr.ok ? `${tr.latencyMs}ms` : '连接失败'}</span>
                    </span>
                  )}

                  {showSkeleton ? (
                    <span className="h-5 w-16 rounded bg-black/[0.045] dark:bg-white/[0.06]" aria-hidden="true" />
                  ) : available ? (
                    <>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isPrimary}
                        onClick={() => onSelectPrimary(kind, det?.defaultModel)}
                        className={`ae-press h-7 px-2.5 rounded-md text-[12px] inline-flex items-center gap-1 transition-colors ${
                          isPrimary
                            ? 'bg-[#225d4e]/[0.12] dark:bg-emerald-400/15 text-[#225d4e] dark:text-emerald-300 border border-[#225d4e]/30 dark:border-emerald-400/30 font-medium'
                            : 'border border-black/[0.09] dark:border-white/[0.11] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/45 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        {isPrimary && <Check className="w-3 h-3" />}
                        <span>{isPrimary ? '主引擎' : '设为主引擎'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={testingKind !== null}
                        onClick={() => void handleTest(kind)}
                        className="ae-press h-7 px-2 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        {testingKind === kind ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        <span>测试</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingLocalKind(kind)}
                        aria-label={`配置 ${label}`}
                        title="自定义路径与参数"
                        className="ae-press w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingLocalKind(kind)}
                      className="ae-press h-7 px-2.5 rounded-md text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                    >
                      指定路径
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Primary Model Selector & API Channel Progressive Disclosure */}
      <div className="divide-y divide-black/[0.07] dark:divide-white/[0.08] border-t border-black/[0.07] dark:border-white/[0.08]">
        {primaryProvider !== 'builtin-demo' && primaryModels.length > 0 && (
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                默认推理模型
              </div>
              <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                用于首页 Agent 对话与项目阶段推演，可随时在输入框切换
              </div>
            </div>
            <select
              value={selectedModelId}
              onChange={(e) => onSelectModel(e.target.value)}
              className="h-8 max-w-[260px] px-2.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] text-[12px] font-mono text-zinc-800 dark:text-zinc-200 outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
            >
              {primaryModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <KeyRound className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                Direct API 通道（可选）
              </div>
              <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate">
                {configuredApis.length > 0
                  ? `已配置：${configuredApis.map((a) => a.label).join('、')}`
                  : '支持 OpenAI 兼容 / Anthropic Claude / Google Gemini API 作为主通道或降级后备'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setApiDrawerOpen(true)}
            className="ae-press ae-btn-secondary h-7 px-3 rounded-md border border-black/[0.09] dark:border-white/[0.11] text-[12px] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/45 shrink-0"
          >
            {configuredApis.length > 0 ? '管理 API' : '配置 API'}
          </button>
        </div>

        {availableLocalCount === 0 && configuredApis.length === 0 && !isScanning && (
          <div className="pt-3.5 divide-y divide-black/[0.05] dark:divide-white/[0.06] text-[12px] text-zinc-500 dark:text-zinc-400">
            <div className="py-2 flex items-center justify-between">
              <span>指定已安装的 CLI 路径</span>
              <span className="font-mono text-[11px]">点上方行内「指定路径」</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span>填入 OpenAI / Anthropic / Gemini Key</span>
              <button
                type="button"
                onClick={() => setApiDrawerOpen(true)}
                className="text-[#225d4e] dark:text-emerald-400 hover:underline font-medium"
              >
                配置 API →
              </button>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span>先用离线推演体验全链路</span>
              <span className="font-mono text-[11px]">后续可在设置 ({modKey},) 切换</span>
            </div>
          </div>
        )}
      </div>

      {/* Local Agent Custom Path Drawer */}
      <SlideOverDrawer
        open={Boolean(editingLocalKind && editingLocalCfg)}
        title={
          editingLocalKind
            ? LOCAL_FALLBACK_LABELS[editingLocalKind] || editingLocalKind
            : '本地 Agent 配置'
        }
        subtitle={editingLocalDet?.statusMessage || '指定本机可执行文件路径与附加参数'}
        widthClass="w-[420px]"
        onClose={() => setEditingLocalKind(null)}
        footer={
          editingLocalKind && (
            <>
              <button
                type="button"
                onClick={() => setEditingLocalKind(null)}
                className="ae-press px-3 py-1.5 rounded-lg text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = patchProvider(editingLocalKind, { enabled: true })
                  void onPersistDraft(next).then(() => onScan())
                  setEditingLocalKind(null)
                }}
                className="ae-btn-primary px-3.5 py-1.5 rounded-lg text-[12px] font-medium"
              >
                保存并重新扫描
              </button>
            </>
          )
        }
      >
        {editingLocalKind && editingLocalCfg && (
          <div className="space-y-4">
            {editingLocalDet?.executablePath && (
              <div className="space-y-1">
                <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">当前探测路径</div>
                <div className="text-[12px] font-mono text-zinc-600 dark:text-zinc-300 break-all">
                  {editingLocalDet.executablePath}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                自定义可执行文件路径
              </label>
              <input
                value={editingLocalCfg.customBinaryPath || ''}
                onChange={(e) =>
                  patchProvider(editingLocalKind, { customBinaryPath: e.target.value })
                }
                placeholder="/opt/homebrew/bin/..."
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                附加启动参数（可选）
              </label>
              <input
                value={editingLocalCfg.extraArgs || ''}
                onChange={(e) => patchProvider(editingLocalKind, { extraArgs: e.target.value })}
                placeholder="例如：--profile default"
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
              />
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Direct API Configuration Drawer */}
      <SlideOverDrawer
        open={apiDrawerOpen}
        title="配置 Direct API 通道"
        subtitle="凭据仅保存在本地工作区配置中"
        widthClass="w-[440px]"
        onClose={() => setApiDrawerOpen(false)}
        footer={
          <>
            <button
              type="button"
              disabled={testingKind !== null || !activeApiCfg?.apiKey?.trim()}
              onClick={() => {
                const next = patchProvider(activeApiKind, { enabled: true })
                void handleTest(activeApiKind, next)
              }}
              className="ae-press ae-btn-secondary px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              {testingKind === activeApiKind ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              测试连接
            </button>
            <button
              type="button"
              onClick={() => {
                const enabled = Boolean(activeApiCfg?.apiKey?.trim())
                const next = patchProvider(activeApiKind, { enabled })
                if (enabled) {
                  onSelectPrimary(activeApiKind, activeApiCfg?.defaultModel, {
                    baseDraft: next,
                    persist: true
                  })
                } else {
                  void onPersistDraft(next)
                }
                setApiDrawerOpen(false)
              }}
              className="ae-btn-primary px-3.5 py-1.5 rounded-lg text-[12px] font-medium"
            >
              {activeApiCfg?.apiKey?.trim() ? '保存并设为主引擎' : '完成'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <SegmentedControl
            size="sm"
            fullWidth
            ariaLabel="API 通道"
            value={activeApiKind}
            onChange={setActiveApiKind}
            options={API_CHANNEL_KINDS.map((api) => ({
              value: api.kind,
              label: api.label.replace(/\s*API$/, '')
            }))}
          />

          {activeApiCfg && (
            <div className="space-y-3.5 pt-1">
              <div className="space-y-1">
                <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">Base URL</label>
                <input
                  value={activeApiCfg.baseUrl || ''}
                  onChange={(e) => patchProvider(activeApiKind, { baseUrl: e.target.value })}
                  placeholder={activeApiMeta.placeholderUrl}
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">API Key</label>
                <input
                  type="password"
                  value={activeApiCfg.apiKey || ''}
                  onChange={(e) =>
                    patchProvider(activeApiKind, {
                      apiKey: e.target.value,
                      enabled: Boolean(e.target.value.trim())
                    })
                  }
                  placeholder="sk-..."
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">默认模型</label>
                <input
                  value={activeApiCfg.defaultModel || ''}
                  onChange={(e) => patchProvider(activeApiKind, { defaultModel: e.target.value })}
                  placeholder={activeApiMeta.placeholderModel}
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
                />
              </div>

              {testResults[activeApiKind] && (
                <div
                  className={`px-3 py-2 rounded-lg text-[12px] flex items-start gap-2 ${
                    testResults[activeApiKind]!.ok
                      ? 'bg-[#225d4e]/[0.08] text-[#225d4e] dark:bg-emerald-500/12 dark:text-emerald-300'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {testResults[activeApiKind]!.ok ? (
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  ) : (
                    <X className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  )}
                  <span className="tabular-nums">
                    {testResults[activeApiKind]!.message} ({testResults[activeApiKind]!.latencyMs}ms)
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </SlideOverDrawer>
    </div>
  )
}
