import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Loader2,
  Monitor,
  Moon,
  Play,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Sun,
  X
} from 'lucide-react'
import { AI_CAPABILITY_META } from '@shared/presets'
import type {
  AICapability,
  AIProviderKind,
  AISettings,
  ProviderDetectionResult,
  ProviderTestResult
} from '@shared/types'
import { useCountUp, useReducedMotion } from '../../components/ui/motion'
import { ProviderLogo } from '../../components/ui/ProviderLogo'
import { SaveStateDot } from '../../components/ui/SaveStateDot'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { shortcut } from '../../components/ui/shortcut'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { Switch } from '../../components/ui/Switch'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

type SettingsTab = 'agents' | 'routing' | 'api' | 'general'

const ALL_PROVIDER_OPTIONS: Array<{ kind: AIProviderKind; label: string }> = [
  { kind: 'local-antigravity', label: 'Google Antigravity' },
  { kind: 'local-codex', label: 'OpenAI Codex' },
  { kind: 'local-claude-code', label: 'Claude Code' },
  { kind: 'local-kimi-code', label: 'Kimi Code' },
  { kind: 'api-openai-compat', label: 'OpenAI 兼容 API' },
  { kind: 'api-anthropic', label: 'Anthropic Claude API' },
  { kind: 'api-gemini', label: 'Google Gemini API' },
  { kind: 'api-image', label: '独立生图 API' },
  { kind: 'builtin-demo', label: '离线推演兜底' }
]

const LatencyValue: React.FC<{ value: number }> = ({ value }) => {
  const animated = Math.round(useCountUp(value, 240))
  return <span className="tabular-nums">{animated}ms</span>
}

interface ChannelSelectProps {
  value: AIProviderKind
  onChange: (next: AIProviderKind) => void
  detections: ProviderDetectionResult[]
  draft: AISettings
  ariaLabel: string
}

const ChannelSelect: React.FC<ChannelSelectProps> = ({
  value,
  onChange,
  detections,
  draft,
  ariaLabel
}) => {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const getAvailability = useCallback(
    (kind: AIProviderKind): { ok: boolean; reason?: string } => {
      if (kind === 'builtin-demo') return { ok: true }
      const det = detections.find((d) => d.kind === kind)
      const cfg = draft.providers[kind]
      if (det?.category === 'local-agent') {
        if (!det.available) return { ok: false, reason: '未检测到' }
        if (!cfg?.enabled) return { ok: false, reason: '已停用' }
        return { ok: true }
      }
      if (!cfg?.apiKey?.trim()) return { ok: false, reason: '未配置 Key' }
      if (!cfg.enabled) return { ok: false, reason: '已停用' }
      return { ok: true }
    },
    [detections, draft.providers]
  )

  const currentLabel = ALL_PROVIDER_OPTIONS.find((o) => o.kind === value)?.label || value
  const currentAvail = getAvailability(value)

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const menu = menuRef.current
    const margin = 8
    const width = Math.max(rect.width, 232)
    menu.style.width = `${width}px`
    const contentHeight = Math.min(280, menu.scrollHeight)
    const spaceBelow = window.innerHeight - rect.bottom - margin - 4
    const spaceAbove = rect.top - margin - 4
    const placeAbove = spaceBelow < contentHeight && spaceAbove > spaceBelow
    const top = placeAbove ? rect.top - contentHeight - 4 : rect.bottom + 4
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin))
    menu.style.top = `${Math.max(margin, top)}px`
    menu.style.left = `${left}px`
    menu.style.maxHeight = `${Math.max(120, placeAbove ? spaceAbove : spaceBelow)}px`
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return
      if (!menuRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="ae-press w-full h-8 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/45 dark:hover:border-emerald-400/45 focus-visible:border-[#225d4e] dark:focus-visible:border-emerald-400 text-[12px] text-zinc-900 dark:text-zinc-100 inline-flex items-center justify-between gap-2"
      >
        <span className="flex items-center gap-2 min-w-0">
          <ProviderLogo kind={value} mono={!currentAvail.ok} className={`w-3.5 h-3.5 shrink-0 ${currentAvail.ok ? '' : 'opacity-50'}`} />
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              currentAvail.ok ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'
            }`}
          />
          <span className="truncate">{currentLabel}</span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-zinc-500 dark:text-zinc-400 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            className="ae-popover-in fixed z-[60] overflow-y-auto rounded-lg border border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] p-1 shadow-[0_10px_30px_rgba(0,0,0,0.12)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.5)]"
          >
            {ALL_PROVIDER_OPTIONS.map((opt) => {
              const avail = getAvailability(opt.kind)
              const selected = opt.kind === value
              return (
                <button
                  key={opt.kind}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(opt.kind)
                    setOpen(false)
                    triggerRef.current?.focus()
                  }}
                  className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left text-[12px] transition-colors ${
                    selected
                      ? 'bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 font-medium'
                      : 'hover:bg-black/[0.045] dark:hover:bg-white/[0.07]'
                  } ${avail.ok ? 'text-zinc-800 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ProviderLogo
                      kind={opt.kind}
                      mono={!avail.ok}
                      className={`w-3.5 h-3.5 shrink-0 ${avail.ok ? '' : 'opacity-45'}`}
                    />
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        avail.ok ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'
                      }`}
                    />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {!avail.ok && avail.reason && (
                      <span className="text-[10.5px] text-zinc-500 dark:text-zinc-400">{avail.reason}</span>
                    )}
                    {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </span>
                </button>
              )
            })}
          </div>,
          document.body
        )}
    </>
  )
}

export const SettingsView: React.FC = () => {
  const {
    settings,
    detections,
    isDetectingProviders,
    dataDir,
    onboardingDevMode,
    platform,
    updateSettings,
    refreshDetections,
    reopenOnboarding,
    notify
  } = useWorkspaceStore()

  const reduced = useReducedMotion()
  const [draft, setDraft] = useState<AISettings | null>(settings)
  const [activeTab, setActiveTab] = useState<SettingsTab>('agents')
  const [editingKind, setEditingKind] = useState<AIProviderKind | null>(null)
  const [testingKind, setTestingKind] = useState<AIProviderKind | null>(null)
  const [testResults, setTestResults] = useState<
    Partial<Record<AIProviderKind, ProviderTestResult>>
  >({})
  const [pingTick, setPingTick] = useState<Partial<Record<AIProviderKind, number>>>({})
  const [spinNonce, setSpinNonce] = useState(0)
  const [copiedPath, setCopiedPath] = useState(false)
  const [saving, setSaving] = useState(false)
  const copiedTimer = useRef<number | undefined>(undefined)
  const baselineRef = useRef<AISettings | null>(settings ? structuredClone(settings) : null)
  const latestDraftRef = useRef<AISettings | null>(draft)
  const latestDirtyRef = useRef(false)
  const saveShortcut = shortcut(platform, 'S')

  useEffect(() => {
    if (settings) {
      baselineRef.current = structuredClone(settings)
      setDraft(structuredClone(settings))
    }
  }, [settings])

  const isDirty = useMemo(() => {
    if (!draft || !settings) return false
    return JSON.stringify(draft) !== JSON.stringify(settings)
  }, [draft, settings])

  latestDraftRef.current = draft
  latestDirtyRef.current = isDirty

  useEffect(() => {
    return () => {
      window.clearTimeout(copiedTimer.current)
      if (latestDirtyRef.current && latestDraftRef.current) {
        const baseline = baselineRef.current
        const unsaved = latestDraftRef.current
        const store = useWorkspaceStore.getState()
        store.notify('设置未保存', 'info', {
          label: '保存',
          onClick: () => {
            const latestStore = useWorkspaceStore.getState()
            const latest = latestStore.settings
            if (!latest || !baseline) {
              void latestStore.updateSettings(unsaved)
              return
            }

            const nextProviders = { ...latest.providers }
            for (const kind of Object.keys(unsaved.providers) as AIProviderKind[]) {
              const baseCfg = baseline.providers[kind]
              const draftCfg = unsaved.providers[kind]
              if (JSON.stringify(draftCfg) === JSON.stringify(baseCfg)) continue
              const mergedCfg = { ...latest.providers[kind] }
              for (const field of Object.keys(draftCfg) as Array<keyof typeof draftCfg>) {
                if (JSON.stringify(draftCfg[field]) !== JSON.stringify(baseCfg?.[field])) {
                  Object.assign(mergedCfg, { [field]: draftCfg[field] })
                }
              }
              nextProviders[kind] = mergedCfg
            }

            const nextRouting = { ...latest.routing }
            for (const cap of Object.keys(unsaved.routing) as AICapability[]) {
              const baseRule = baseline.routing[cap]
              const draftRule = unsaved.routing[cap]
              if (JSON.stringify(draftRule) === JSON.stringify(baseRule)) continue
              const mergedRule = { ...latest.routing[cap] }
              for (const field of Object.keys(draftRule) as Array<keyof typeof draftRule>) {
                if (JSON.stringify(draftRule[field]) !== JSON.stringify(baseRule?.[field])) {
                  Object.assign(mergedRule, { [field]: draftRule[field] })
                }
              }
              nextRouting[cap] = mergedRule
            }

            const merged: AISettings = {
              ...latest,
              theme: unsaved.theme !== baseline.theme ? unsaved.theme : latest.theme,
              providers: nextProviders,
              routing: nextRouting
            }
            void latestStore.updateSettings(merged)
          }
        })
      }
    }
  }, [])

  const handleSave = useCallback(async () => {
    if (!draft || !isDirty || saving) return
    setSaving(true)
    try {
      await updateSettings(draft)
    } finally {
      setSaving(false)
    }
  }, [draft, isDirty, saving, updateSettings])

  // Global Cmd/Ctrl+S shortcut when dirty
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && !event.shiftKey && !event.altKey) {
        if (!isDirty) return
        event.preventDefault()
        void handleSave()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSave, isDirty])

  if (!draft) return null

  const localDetections = detections.filter((d) => d.category === 'local-agent')
  const apiDetections = detections.filter((d) => d.category === 'api')
  const editingDet = detections.find((d) => d.kind === editingKind) || null
  const editingCfg = editingKind ? draft.providers[editingKind] : null

  const patchProvider = (
    kind: AIProviderKind,
    patch: Partial<AISettings['providers'][AIProviderKind]>
  ): void => {
    setDraft({
      ...draft,
      providers: {
        ...draft.providers,
        [kind]: {
          ...draft.providers[kind],
          ...patch
        }
      }
    })
  }

  const patchRouting = (
    capability: AICapability,
    patch: Partial<AISettings['routing'][AICapability]>
  ): void => {
    setDraft({
      ...draft,
      routing: {
        ...draft.routing,
        [capability]: {
          ...draft.routing[capability],
          ...patch
        }
      }
    })
  }

  const handleThemeChange = (nextTheme: AISettings['theme']): void => {
    if (nextTheme === draft.theme) return
    const next = { ...draft, theme: nextTheme }
    const applyDomTheme = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      const isDark = nextTheme === 'dark' || (nextTheme === 'system' && prefersDark)
      document.documentElement.classList.toggle('dark', isDark)
      setDraft(next)
    }

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => { ready?: Promise<void> }
    }
    if (!reduced && typeof docWithVT.startViewTransition === 'function') {
      try {
        docWithVT.startViewTransition(() => {
          applyDomTheme()
        })
      } catch {
        applyDomTheme()
      }
    } else {
      applyDomTheme()
    }
    void updateSettings(next, { silent: true })
  }

  const handleRefreshDetections = (): void => {
    setSpinNonce((n) => n + 1)
    void refreshDetections()
  }

  const handleCopyPath = async (): Promise<void> => {
    if (!dataDir) return
    try {
      await navigator.clipboard.writeText(dataDir)
      setCopiedPath(true)
      window.clearTimeout(copiedTimer.current)
      copiedTimer.current = window.setTimeout(() => setCopiedPath(false), 1600)
      notify('已复制数据目录路径', 'success')
    } catch {
      notify('复制路径失败', 'error')
    }
  }

  const handleTestProvider = async (kind: AIProviderKind): Promise<void> => {
    await updateSettings(draft, { silent: true })
    setTestingKind(kind)
    try {
      const res = await window.aeStudio.testProvider(kind)
      setTestResults((prev) => ({ ...prev, [kind]: res }))
      if (res.ok) {
        setPingTick((prev) => ({ ...prev, [kind]: (prev[kind] ?? 0) + 1 }))
      }
      notify(
        res.ok ? `连通成功 (${res.latencyMs}ms)` : `连通失败：${res.message}`,
        res.ok ? 'success' : 'error'
      )
    } finally {
      setTestingKind(null)
    }
  }

  const renderProviderList = (list: ProviderDetectionResult[]): React.ReactNode => (
    <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
      {list.map((det) => {
        const cfg = draft.providers[det.kind]
        const tr = testResults[det.kind]
        const isLocal = det.category === 'local-agent'
        const ready = isLocal ? det.available : Boolean(cfg?.apiKey?.trim())
        const statusLabel = isLocal
          ? det.available
            ? det.version || '已就绪'
            : '未检测到'
          : cfg?.apiKey?.trim()
            ? cfg.defaultModel || '已配置'
            : '未配置'
        const failed = Boolean(tr && !tr.ok)
        const pingId = pingTick[det.kind] ?? 0

        return (
          <div
            key={det.kind}
            role="button"
            tabIndex={0}
            aria-label={`配置 ${det.label}`}
            onClick={() => setEditingKind(det.kind)}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setEditingKind(det.kind)
              }
            }}
            className="ae-row group relative py-3.5 px-3 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
          >
            {/* Left 2px rose bar fades in when connection test fails */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-rose-500 dark:bg-rose-400 transition-opacity duration-200 ${
                failed ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Field 1: Brand Logo + Name + Status Dot */}
            <div className="min-w-0 flex items-center gap-2.5 flex-1">
              <ProviderLogo
                kind={det.kind}
                mono={!ready}
                className={`w-4 h-4 shrink-0 ${ready ? '' : 'opacity-45'}`}
              />
              <span className="text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {det.label}
              </span>
              <span className="relative inline-flex h-2 w-2 shrink-0 items-center justify-center">
                {pingId > 0 && tr?.ok && (
                  <span
                    key={`ping-${pingId}`}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-emerald-500/45 ae-ping-once"
                  />
                )}
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    tr
                      ? tr.ok
                        ? 'bg-emerald-500'
                        : 'bg-rose-500 dark:bg-rose-400'
                      : ready
                        ? 'bg-emerald-500'
                        : 'bg-zinc-300 dark:bg-zinc-600'
                  }`}
                />
              </span>
            </div>

            {/* Field 2: Version or Latency Status */}
            <div className="flex items-center gap-3 shrink-0 text-[12px]">
              {/* Hover/focus-within icon actions */}
              <div className="ae-reveal flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={testingKind !== null}
                  title="测试连接"
                  aria-label={`测试 ${det.label} 连接`}
                  onClick={(e) => {
                    e.stopPropagation()
                    void handleTestProvider(det.kind)
                  }}
                  className="ae-press w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-40"
                >
                  {testingKind === det.kind ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  title="配置参数"
                  aria-label={`配置 ${det.label} 参数`}
                  onClick={(e) => {
                    e.stopPropagation()
                    setEditingKind(det.kind)
                  }}
                  className="ae-press w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="min-w-[84px] text-right">
                {tr ? (
                  <span
                    title={tr.message}
                    className={`inline-flex items-center justify-end gap-1 tabular-nums ${
                      tr.ok
                        ? 'text-[#225d4e] dark:text-emerald-300'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {tr.ok ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                    <LatencyValue value={tr.latencyMs} />
                  </span>
                ) : (
                  <span className="text-zinc-500 dark:text-zinc-400 truncate max-w-[160px] inline-block tabular-nums">
                    {statusLabel}
                  </span>
                )}
              </div>

              {/* Field 3: Switch */}
              <div onClick={(e) => e.stopPropagation()}>
                <Switch
                  checked={cfg?.enabled ?? false}
                  onChange={(enabled) => patchProvider(det.kind, { enabled })}
                  ariaLabel={`启用 ${det.label}`}
                />
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Sub-header */}
      <div className="relative h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3">
        <SegmentedControl
          size="sm"
          ariaLabel="设置分区"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'agents', label: '本地 Agent' },
            { value: 'routing', label: '能力路由' },
            { value: 'api', label: 'API 通道' },
            { value: 'general', label: '外观与数据' }
          ]}
        />

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isDetectingProviders}
            onClick={handleRefreshDetections}
            className="ae-press h-7 px-2.5 rounded-md text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw
              key={spinNonce}
              className={`w-3.5 h-3.5 ${spinNonce > 0 ? 'ae-spin-once' : ''}`}
            />
            <span>重新探测</span>
          </button>

          <div className="inline-flex items-center gap-2">
            <SaveStateDot status={saving ? 'saving' : isDirty ? 'dirty' : 'saved'} />
            {isDirty ? (
              <button
                type="button"
                disabled={saving}
                title={`保存设置 (${saveShortcut})`}
                onClick={() => void handleSave()}
                className="ae-btn-primary h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? '保存中…' : '保存设置'}</span>
              </button>
            ) : (
              <span
                className="h-7 pr-1.5 inline-flex items-center text-[12px] text-zinc-500 dark:text-zinc-400"
                role="status"
                aria-live="polite"
              >
                已保存
              </span>
            )}
          </div>
        </div>

        {/* Sweep progress line directly under header while re-detecting */}
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-[1.5px] overflow-hidden">
          {isDetectingProviders && (
            <div className="h-full w-2/5 bg-[#225d4e] dark:bg-[#4ab394] ae-animate-sweep" />
          )}
        </div>
      </div>

      {/* Local Scroll Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 selectable">
        <div className="max-w-[920px] mx-auto">
          {activeTab === 'agents' && renderProviderList(localDetections)}
          {activeTab === 'api' && renderProviderList(apiDetections)}

          {activeTab === 'routing' && (
            <div className="border-t border-black/[0.07] dark:border-white/[0.08]">
              <div className="grid grid-cols-[170px_1fr_28px_1fr_150px] gap-2 items-center py-2.5 px-2 border-b border-black/[0.07] dark:border-white/[0.08] text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                <span>能力槽位</span>
                <span>主通道</span>
                <span className="sr-only">降级流向</span>
                <span>自动降级</span>
                <span>子模型覆盖</span>
              </div>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {(Object.keys(AI_CAPABILITY_META) as AICapability[]).map((cap) => {
                  const meta = AI_CAPABILITY_META[cap]
                  const rule = draft.routing[cap] || {
                    capability: cap,
                    primary: 'local-antigravity' as AIProviderKind,
                    fallback: 'local-codex' as AIProviderKind
                  }
                  return (
                    <div
                      key={cap}
                      className="group grid grid-cols-[170px_1fr_28px_1fr_150px] gap-2 items-center py-3 px-2 hover:bg-black/[0.018] dark:hover:bg-white/[0.025] transition-colors"
                    >
                      <span className="text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100 truncate pr-2 border-r border-black/[0.06] dark:border-white/[0.07]">
                        {meta.label}
                      </span>

                      <ChannelSelect
                        value={rule.primary}
                        onChange={(primary) => patchRouting(cap, { primary })}
                        detections={detections}
                        draft={draft}
                        ariaLabel={`${meta.label} 主通道`}
                      />

                      <div
                        className="flex items-center justify-center text-zinc-400 dark:text-zinc-500 group-hover:text-[#225d4e] dark:group-hover:text-emerald-400 transition-colors"
                        aria-hidden="true"
                      >
                        <span className="w-2 h-px bg-current transition-all duration-200 group-hover:w-3" />
                        <ArrowRight className="w-3 h-3 -ml-1 transition-transform duration-200 group-hover:translate-x-0.5" />
                      </div>

                      <ChannelSelect
                        value={rule.fallback}
                        onChange={(fallback) => patchRouting(cap, { fallback })}
                        detections={detections}
                        draft={draft}
                        ariaLabel={`${meta.label} 自动降级通道`}
                      />

                      <div className="pl-2 border-l border-black/[0.06] dark:border-white/[0.07]">
                        <input
                          value={rule.modelOverride || ''}
                          onChange={(e) => patchRouting(cap, { modelOverride: e.target.value })}
                          placeholder="默认"
                          aria-label={`${meta.label} 子模型覆盖`}
                          className="w-full h-8 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] text-[12px] font-mono text-zinc-800 dark:text-zinc-100 outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {activeTab === 'general' && (
            <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              <div className="py-4 flex items-center justify-between gap-4">
                <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                  界面外观
                </span>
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

              <div className="py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                    本地数据目录
                  </span>
                  {onboardingDevMode && (
                    <span className="px-1.5 py-0.5 rounded bg-[#225d4e]/[0.08] dark:bg-emerald-400/12 text-[#225d4e] dark:text-emerald-300 text-[10.5px] font-mono">
                      DEV 临时隔离
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="text-[12px] font-mono text-zinc-500 dark:text-zinc-400 truncate"
                    title={dataDir}
                  >
                    {dataDir}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyPath()}
                    title="复制路径"
                    aria-label="复制数据目录路径"
                    className="ae-press w-7 h-7 rounded-md shrink-0 flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                  >
                    {copiedPath ? (
                      <Check className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400 ae-check-pop" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                    新手引导
                  </div>
                  <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    重新查看核心功能、使用指引与本机 AI Agent 扫描配置
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => reopenOnboarding()}
                  className="ae-press ae-btn-secondary h-7 px-3 rounded-md border border-black/[0.09] dark:border-white/[0.11] text-[12px] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/45 inline-flex items-center gap-1.5 shrink-0"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>重新打开引导</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Slide-Over Provider Configuration Drawer */}
      <SlideOverDrawer
        open={Boolean(editingKind && editingDet && editingCfg)}
        title={editingDet?.label || '通道配置'}
        subtitle={editingDet?.statusMessage}
        widthClass="w-[440px]"
        onClose={() => setEditingKind(null)}
        footer={
          editingKind && (
            <>
              <button
                type="button"
                disabled={testingKind !== null}
                onClick={() => void handleTestProvider(editingKind)}
                className="ae-press ae-btn-secondary px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 hover:border-[#225d4e]/50 disabled:opacity-45"
              >
                {testingKind === editingKind ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                测试连接
              </button>
              <button
                type="button"
                onClick={() => {
                  void updateSettings(draft)
                  setEditingKind(null)
                }}
                className="ae-btn-primary px-3.5 py-1.5 rounded-lg text-[12px] font-medium"
              >
                保存配置
              </button>
            </>
          )
        }
      >
        {editingKind && editingDet && editingCfg && (
          <div className="space-y-4">
            <div className="flex items-center justify-between py-2 border-b border-black/[0.06] dark:border-white/[0.07] text-[13px]">
              <span className="text-zinc-900 dark:text-zinc-100">启用该通道</span>
              <Switch
                checked={editingCfg.enabled}
                onChange={(enabled) => patchProvider(editingKind, { enabled })}
                ariaLabel={`启用 ${editingDet.label}`}
              />
            </div>

            {editingDet.category === 'local-agent' ? (
              <>
                {editingDet.executablePath && (
                  <div className="space-y-1">
                    <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">已探测路径</div>
                    <div className="text-[12px] font-mono text-zinc-600 dark:text-zinc-300 break-all">
                      {editingDet.executablePath}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                    自定义可执行文件路径（可选）
                  </label>
                  <input
                    value={editingCfg.customBinaryPath || ''}
                    onChange={(e) =>
                      patchProvider(editingKind, { customBinaryPath: e.target.value })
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
                    value={editingCfg.extraArgs || ''}
                    onChange={(e) => patchProvider(editingKind, { extraArgs: e.target.value })}
                    placeholder="例如：--profile default"
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">Base URL</label>
                  <input
                    value={editingCfg.baseUrl || ''}
                    onChange={(e) => patchProvider(editingKind, { baseUrl: e.target.value })}
                    placeholder="https://api.openai.com/v1"
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">API Key</label>
                  <input
                    type="password"
                    value={editingCfg.apiKey || ''}
                    onChange={(e) => patchProvider(editingKind, { apiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">默认模型</label>
                  <input
                    value={editingCfg.defaultModel || ''}
                    onChange={(e) => patchProvider(editingKind, { defaultModel: e.target.value })}
                    placeholder="gpt-4.1"
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e] dark:focus:border-emerald-500"
                  />
                </div>
              </>
            )}

            {testResults[editingKind] && (
              <div
                className={`px-3 py-2 rounded-lg text-[12px] flex items-start gap-2 ${
                  testResults[editingKind]!.ok
                    ? 'bg-[#225d4e]/[0.08] text-[#225d4e] dark:bg-emerald-500/12 dark:text-emerald-300'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                }`}
              >
                {testResults[editingKind]!.ok ? (
                  <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                ) : (
                  <X className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                )}
                <span className="tabular-nums">
                  {testResults[editingKind]!.message} ({testResults[editingKind]!.latencyMs}ms)
                </span>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  )
}
