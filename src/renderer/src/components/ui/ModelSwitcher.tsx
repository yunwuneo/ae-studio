import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Plus, RefreshCw, Search } from 'lucide-react'
import { PROVIDER_MODEL_CATALOG } from '@shared/presets'
import type { AIProviderKind, ProviderModelOption, ReasoningEffort } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { ProviderLogo } from './ProviderLogo'
import { shortcut } from './shortcut'
import { usePresence } from './usePresence'

export { ProviderLogo }

const SWITCHABLE_PROVIDERS: AIProviderKind[] = [
  'local-antigravity',
  'local-codex',
  'local-claude-code',
  'local-kimi-code',
  'api-openai-compat',
  'api-anthropic',
  'api-gemini',
  'builtin-demo'
]

const EFFORT_LABELS: Record<ReasoningEffort, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'XHigh',
  max: 'Max',
  ultra: 'Ultra'
}

const EFFORT_ORDER: ReasoningEffort[] = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra']
const EFFORT_SUFFIX_RE =
  /\s*\((none|minimal|low|medium|med|high|xhigh|extra\s*high|extra|max|ultra)\)\s*$/i

function parseEffortWord(raw: string): ReasoningEffort | undefined {
  const s = raw.trim().toLowerCase()
  if (s === 'med') return 'medium'
  if (s === 'extra' || s === 'extra high') return 'xhigh'
  return EFFORT_ORDER.includes(s as ReasoningEffort) ? (s as ReasoningEffort) : undefined
}

function stripEffortSuffix(text: string): { base: string; effort?: ReasoningEffort } {
  const m = text.match(EFFORT_SUFFIX_RE)
  if (!m) return { base: text.trim() }
  const effort = parseEffortWord(m[1])
  return effort ? { base: text.slice(0, m.index).trim(), effort } : { base: text.trim() }
}

/**
 * Defensive UI-side grouping so even cached/unnormalized effort-suffixed models
 * (e.g. "Gemini Neon (High)", "Gemini Neon (Low)") always appear as one clean base
 * model row in the middle column with separate Thinking Levels on the right column.
 */
function normalizeModelOptions(rawList: ProviderModelOption[]): ProviderModelOption[] {
  const map = new Map<string, ProviderModelOption>()
  for (const item of rawList) {
    const parsed = stripEffortSuffix(item.label)
    const key = parsed.base.toLowerCase()
    const existing = map.get(key)
    const hasExplicitEfforts = Array.isArray(item.efforts)
    const itemEfforts = new Set<ReasoningEffort>(item.efforts || [])
    if (parsed.effort) itemEfforts.add(parsed.effort)

    const nextEffortMap: Partial<Record<ReasoningEffort, string>> = {
      ...(item.effortModelIds || {})
    }
    if (parsed.effort && !nextEffortMap[parsed.effort]) {
      nextEffortMap[parsed.effort] = item.id
    }

    if (!existing) {
      const sorted = [...itemEfforts].sort(
        (a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b)
      )
      map.set(key, {
        ...item,
        id: parsed.effort ? parsed.base : item.id,
        label: parsed.base,
        defaultEffort: item.defaultEffort || parsed.effort,
        efforts: sorted.length > 0 ? sorted : hasExplicitEfforts ? [] : undefined,
        effortModelIds: Object.keys(nextEffortMap).length > 0 ? nextEffortMap : undefined
      })
    } else {
      const mergedEfforts = new Set<ReasoningEffort>([
        ...(existing.efforts || []),
        ...itemEfforts
      ])
      const sorted = [...mergedEfforts].sort(
        (a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b)
      )
      existing.isDefault = existing.isDefault || item.isDefault
      existing.efforts =
        sorted.length > 0
          ? sorted
          : existing.efforts !== undefined || hasExplicitEfforts
            ? []
            : undefined
      const mergedMap = { ...(existing.effortModelIds || {}), ...nextEffortMap }
      existing.effortModelIds = Object.keys(mergedMap).length > 0 ? mergedMap : undefined
      if (!existing.defaultEffort && (item.defaultEffort || parsed.effort)) {
        existing.defaultEffort = item.defaultEffort || parsed.effort
      }
    }
  }
  return [...map.values()]
}

const RAIL_BADGE: Partial<Record<AIProviderKind, string>> = {
  'local-codex': 'CO',
  'api-openai-compat': 'API'
}

interface PopoverPos {
  left: number
  width: number
  height: number
  top?: number
  bottom?: number
}

interface ModelSwitcherProps {
  compact?: boolean
}

export const ModelSwitcher: React.FC<ModelSwitcherProps> = ({ compact = false }) => {
  const { platform, settings, detections, setActiveAgentModel, refreshDetections, setNavSection } =
    useWorkspaceStore()

  const [open, setOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshSpinNonce, setRefreshSpinNonce] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [pos, setPos] = useState<PopoverPos | null>(null)
  const { mounted: popoverMounted, visible: popoverVisible } = usePresence(open, 150)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const routingRule = settings?.routing.agent_chat
  const requestedProvider: AIProviderKind = routingRule?.primary || 'local-antigravity'
  const requestedDet = detections.find((d) => d.kind === requestedProvider)
  const firstAvailableDet =
    detections.find((d) => d.category === 'local-agent' && d.available) ||
    detections.find((d) => d.available)

  const activeProvider: AIProviderKind =
    requestedProvider === 'builtin-demo' || requestedDet?.available
      ? requestedProvider
      : firstAvailableDet?.kind || 'builtin-demo'

  // Which provider tab is currently being browsed inside the popover
  const [browseProvider, setBrowseProvider] = useState<AIProviderKind>(activeProvider)

  useEffect(() => {
    if (open) {
      setBrowseProvider(activeProvider)
      setSearchQuery('')
      requestAnimationFrame(() => searchRef.current?.focus())
    }
  }, [open, activeProvider])

  const getModelsForProvider = useCallback(
    (kind: AIProviderKind): ProviderModelOption[] => {
      const det = detections.find((d) => d.kind === kind)
      const cat = PROVIDER_MODEL_CATALOG[kind] || PROVIDER_MODEL_CATALOG['builtin-demo']
      const cfg = settings?.providers[kind]
      const raw = det?.models && det.models.length > 0 ? det.models : cat.models
      const normalized = normalizeModelOptions(raw)
      if (cfg?.defaultModel && !normalized.some((m) => m.id === cfg.defaultModel)) {
        normalized.unshift({ id: cfg.defaultModel, label: cfg.defaultModel })
      }
      return normalized
    },
    [detections, settings?.providers]
  )

  const activeCatalog =
    PROVIDER_MODEL_CATALOG[activeProvider] || PROVIDER_MODEL_CATALOG['builtin-demo']
  const activeDet = detections.find((d) => d.kind === activeProvider)
  const activeProviderModels = useMemo(
    () => getModelsForProvider(activeProvider),
    [getModelsForProvider, activeProvider]
  )

  const activeModelId = useMemo(() => {
    if (activeProvider === 'builtin-demo') return 'builtin-local'
    const rawCandidate = routingRule?.modelOverride
    if (rawCandidate) {
      const cleanBase = stripEffortSuffix(rawCandidate).base
      const matched = activeProviderModels.find(
        (m) =>
          m.id.toLowerCase() === rawCandidate.toLowerCase() ||
          m.id.toLowerCase() === cleanBase.toLowerCase() ||
          m.label.toLowerCase() === cleanBase.toLowerCase()
      )
      if (matched) return matched.id
      if (activeProvider === requestedProvider && rawCandidate !== 'auto') return cleanBase
    }
    const defClean = activeDet?.defaultModel ? stripEffortSuffix(activeDet.defaultModel).base : ''
    const defMatch = activeProviderModels.find(
      (m) => m.id === activeDet?.defaultModel || m.label === defClean
    )
    return defMatch?.id || activeProviderModels[0]?.id || activeCatalog.defaultModel
  }, [
    activeProvider,
    requestedProvider,
    routingRule?.modelOverride,
    activeProviderModels,
    activeDet?.defaultModel,
    activeCatalog.defaultModel
  ])

  const activeModelOpt = activeProviderModels.find((m) => m.id === activeModelId)
  const activeEfforts = useMemo<ReasoningEffort[]>(() => {
    if (!activeCatalog.supportsEffort) return []
    if (activeModelOpt?.efforts !== undefined) return activeModelOpt.efforts
    return activeCatalog.efforts
  }, [activeCatalog.supportsEffort, activeCatalog.efforts, activeModelOpt?.efforts])

  const activeEffort: ReasoningEffort | undefined = useMemo(() => {
    if (activeEfforts.length === 0) return undefined
    if (routingRule?.reasoningEffort && activeEfforts.includes(routingRule.reasoningEffort)) {
      return routingRule.reasoningEffort
    }
    return (
      activeModelOpt?.defaultEffort ||
      activeDet?.defaultEffort ||
      activeCatalog.defaultEffort ||
      activeEfforts[0]
    )
  }, [
    activeEfforts,
    routingRule?.reasoningEffort,
    activeModelOpt?.defaultEffort,
    activeDet?.defaultEffort,
    activeCatalog.defaultEffort
  ])

  const triggerModelLabel = useMemo(() => {
    if (activeProvider === 'builtin-demo') return '离线推演'
    if (activeModelOpt) {
      return activeModelOpt.id === 'auto'
        ? activeCatalog.shortLabel
        : stripEffortSuffix(activeModelOpt.label).base
    }
    return stripEffortSuffix(activeModelId || activeCatalog.shortLabel).base
  }, [activeProvider, activeModelOpt, activeModelId, activeCatalog.shortLabel])

  // Browsed provider inside 3-column popover
  const browseCatalog =
    PROVIDER_MODEL_CATALOG[browseProvider] || PROVIDER_MODEL_CATALOG['builtin-demo']
  const browseDet = detections.find((d) => d.kind === browseProvider)
  const browseAvailable =
    browseProvider === 'builtin-demo' ? true : Boolean(browseDet?.available)
  const browseModels = useMemo(
    () => (browseAvailable ? getModelsForProvider(browseProvider) : []),
    [browseAvailable, getModelsForProvider, browseProvider]
  )
  const filteredBrowseModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return browseModels
    return browseModels.filter(
      (m) => m.label.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
    )
  }, [browseModels, searchQuery])

  // Efforts panel shows efforts for the currently active model (when browsing active provider)
  // or the browsed provider's default model
  const effortTargetModel =
    browseProvider === activeProvider
      ? activeModelOpt || browseModels[0]
      : browseModels[0]
  const rightEfforts: ReasoningEffort[] =
    browseAvailable && browseCatalog.supportsEffort
      ? effortTargetModel?.efforts !== undefined
        ? effortTargetModel.efforts
        : browseCatalog.efforts
      : []

  const computePosition = useCallback((): void => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const MARGIN = 12
    const TOP_SAFE = 52
    const GAP = 8
    const width = Math.min(520, window.innerWidth - MARGIN * 2)
    const left = Math.max(MARGIN, Math.min(rect.right - width, window.innerWidth - width - MARGIN))

    const spaceAbove = rect.top - TOP_SAFE - GAP
    const spaceBelow = window.innerHeight - rect.bottom - MARGIN - GAP
    const preferBelow = spaceBelow >= spaceAbove && spaceBelow >= 240
    const avail = preferBelow ? spaceBelow : spaceAbove
    const height = Math.max(220, Math.min(352, avail))

    if (preferBelow) {
      setPos({ left, width, height, top: rect.bottom + GAP })
    } else {
      setPos({ left, width, height, bottom: window.innerHeight - rect.top + GAP })
    }
  }, [])

  const handleSelectModel = useCallback(
    (kind: AIProviderKind, opt: ProviderModelOption): void => {
      const cat = PROVIDER_MODEL_CATALOG[kind]
      const efforts = cat.supportsEffort
        ? opt.efforts !== undefined
          ? opt.efforts
          : cat.efforts
        : []
      const nextEffort =
        efforts.length > 0
          ? activeEffort && efforts.includes(activeEffort)
            ? activeEffort
            : opt.defaultEffort && efforts.includes(opt.defaultEffort)
              ? opt.defaultEffort
              : cat.defaultEffort && efforts.includes(cat.defaultEffort)
                ? cat.defaultEffort
                : efforts[0]
          : undefined
      void setActiveAgentModel({
        provider: kind,
        model: opt.id,
        effort: nextEffort
      })
      if (efforts.length === 0) {
        setOpen(false)
      }
    },
    [activeEffort, setActiveAgentModel]
  )

  useEffect(() => {
    if (!open) return
    computePosition()

    const onMouseDown = (e: MouseEvent): void => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.isComposing) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus({ preventScroll: true })
        return
      }
      if ((e.metaKey || e.ctrlKey) && /^[1-8]$/.test(e.key) && browseAvailable) {
        const idx = Number(e.key) - 1
        const opt = filteredBrowseModels[idx]
        if (opt) {
          e.preventDefault()
          e.stopPropagation()
          handleSelectModel(browseProvider, opt)
        }
      }
    }
    const onRelayout = (): void => computePosition()

    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', onRelayout)
    window.addEventListener('scroll', onRelayout, true)
    return () => {
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', onRelayout)
      window.removeEventListener('scroll', onRelayout, true)
    }
  }, [open, computePosition, browseAvailable, browseProvider, filteredBrowseModels, handleSelectModel])

  const handleSelectEffort = (effort: ReasoningEffort): void => {
    const targetModelId =
      browseProvider === activeProvider
        ? activeModelId
        : effortTargetModel?.id || browseCatalog.defaultModel
    void setActiveAgentModel({
      provider: browseProvider,
      model: targetModelId,
      effort
    })
    setOpen(false)
  }

  const handleRefresh = async (): Promise<void> => {
    if (refreshing) return
    setRefreshSpinNonce((n) => n + 1)
    setRefreshing(true)
    try {
      await refreshDetections()
    } finally {
      setRefreshing(false)
    }
  }

  const shortEffortModelTitle = useMemo(() => {
    const label = effortTargetModel?.label || browseCatalog.shortLabel
    const words = label.split(/\s+/)
    return words.length > 1 ? words.slice(-1)[0] : label
  }, [effortTargetModel?.label, browseCatalog.shortLabel])

  const browseIdx = Math.max(0, SWITCHABLE_PROVIDERS.indexOf(browseProvider))

  return (
    <>
      {/* Clean Single-Row T3 Code–Style Trigger: [Logo] Model  Level */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${activeCatalog.shortLabel} · ${triggerModelLabel}${activeEffort ? ` · ${EFFORT_LABELS[activeEffort]}` : ''}`}
        className={`ae-press h-7 px-2 rounded-md inline-flex items-center gap-1.5 text-[12.5px] whitespace-nowrap shrink-0 ${
          open
            ? 'bg-black/[0.065] dark:bg-white/[0.1] text-zinc-900 dark:text-zinc-100'
            : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.07]'
        }`}
      >
        <ProviderLogo kind={activeProvider} className="w-4 h-4 shrink-0" />
        <span className={`truncate font-medium ${compact ? 'max-w-[84px]' : 'max-w-[140px]'}`}>
          {triggerModelLabel}
        </span>
        {activeEffort && (
          <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400 shrink-0">
            {EFFORT_LABELS[activeEffort]}
          </span>
        )}
        <ChevronDown
          className={`w-3 h-3 text-zinc-500 dark:text-zinc-400 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-zinc-600 dark:text-zinc-300' : ''
          }`}
        />
      </button>

      {/* T3 Code–Style 3-Column Portal Popover: Provider Rail | Model List | Thinking Level */}
      {popoverMounted &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            data-model-switcher={open ? '' : undefined}
            role="dialog"
            aria-label="选择提供商、模型与思考强度"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: pos.left,
              width: pos.width,
              height: pos.height,
              ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }),
              transition: 'transform 175ms var(--ease-out-expo), opacity 140ms ease'
            }}
            className={`z-[80] flex rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/98 dark:bg-[#191B1F]/98 backdrop-blur-md text-zinc-900 dark:text-zinc-100 shadow-[0_12px_32px_rgba(0,0,0,0.09)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.48)] overflow-hidden ${
              pos.top !== undefined ? 'origin-top-right' : 'origin-bottom-right'
            } ${
              popoverVisible
                ? 'opacity-100 scale-100 translate-y-0'
                : pos.top !== undefined
                  ? 'opacity-0 scale-[0.97] -translate-y-1.5 pointer-events-none'
                  : 'opacity-0 scale-[0.97] translate-y-1.5 pointer-events-none'
            }`}
          >
            {/* Column 1: Left Provider Icon Rail */}
            <div className="w-[46px] shrink-0 border-r border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#141518] flex flex-col justify-between py-2">
              <div className="relative flex flex-col items-center gap-1 overflow-y-auto px-1">
                {/* Gliding active provider rail indicator */}
                <span
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(0, ${browseIdx * 36 + 6}px, 0)`,
                    transition: 'transform 220ms var(--ease-spring)'
                  }}
                  className="pointer-events-none absolute right-0 top-0 w-[2.5px] h-5 rounded-full bg-[#225d4e] dark:bg-emerald-400"
                />
                {SWITCHABLE_PROVIDERS.map((kind) => {
                  const meta = PROVIDER_MODEL_CATALOG[kind]
                  const det = detections.find((d) => d.kind === kind)
                  const available = kind === 'builtin-demo' ? true : Boolean(det?.available)
                  const selected = kind === browseProvider
                  const badge = RAIL_BADGE[kind]
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setBrowseProvider(kind)}
                      title={available ? meta.shortLabel : `${meta.shortLabel}（不可用）`}
                      className={`ae-press relative w-8 h-8 rounded-lg flex items-center justify-center ${
                        selected
                          ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-900 dark:text-zinc-50'
                          : available
                            ? 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
                            : 'text-zinc-400 dark:text-zinc-500 opacity-35 grayscale hover:opacity-65'
                      }`}
                    >
                      <ProviderLogo
                        kind={kind}
                        mono={!available}
                        className="w-[17px] h-[17px]"
                      />
                      {badge && (
                        <span className="absolute bottom-[1px] right-[1px] px-[2.5px] rounded-[3px] bg-white/95 dark:bg-[#141518]/95 text-[7px] font-bold leading-[9px] tracking-tighter text-zinc-700 dark:text-zinc-300 border border-black/[0.08] dark:border-white/[0.12]">
                          {badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-col items-center gap-1 pt-1.5 border-t border-black/[0.06] dark:border-white/[0.07]">
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void handleRefresh()}
                  title="重新探测本机模型"
                  className="w-8 h-7 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] disabled:opacity-40"
                >
                  <RefreshCw
                    key={refreshSpinNonce}
                    className={`w-3.5 h-3.5 ${refreshSpinNonce > 0 ? 'ae-spin-once' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setNavSection('settings')
                  }}
                  title="通道与 API 设置"
                  className="w-8 h-7 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.06]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Column 2: Middle Searchable Model List */}
            <div className="flex-1 min-w-0 flex flex-col border-r border-black/[0.07] dark:border-white/[0.08]">
              <div className="h-10 shrink-0 px-3 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                <input
                  ref={searchRef}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`搜索 ${browseCatalog.shortLabel} 模型…`}
                  className="flex-1 min-w-0 bg-transparent text-[12.5px] outline-none placeholder:text-zinc-500 dark:placeholder:text-zinc-400"
                />
                {browseDet?.modelSource && browseDet.modelSource !== 'builtin' && (
                  <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
                    {browseDet.modelSource === 'live' ? '实时' : 'json'}
                  </span>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5">
                {!browseAvailable ? (
                  <div className="h-full px-4 flex flex-col items-center justify-center text-center space-y-2">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-zinc-700 dark:text-zinc-200">
                      <ProviderLogo kind={browseProvider} className="w-3.5 h-3.5 opacity-60" />
                      <span>{browseCatalog.shortLabel}</span>
                      <span className="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-[10.5px] text-zinc-500 dark:text-zinc-400">
                        不可用
                      </span>
                    </div>
                    <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      {browseDet?.statusMessage || '本机未检测到该 Agent 或未配置 API Key'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        setNavSection('settings')
                      }}
                      className="mt-1 px-2.5 py-1 rounded-md border border-black/[0.1] dark:border-white/[0.12] text-[11.5px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
                    >
                      前往通道设置
                    </button>
                  </div>
                ) : (
                  <>
                    {filteredBrowseModels.map((opt, idx) => {
                      const isSelected =
                        browseProvider === activeProvider && opt.id === activeModelId
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectModel(browseProvider, opt)}
                          className={`ae-press w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-[12.5px] ${
                            isSelected
                              ? 'bg-black/[0.065] dark:bg-white/[0.1] text-zinc-900 dark:text-zinc-50 font-medium'
                              : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <ProviderLogo
                              kind={browseProvider}
                              className="w-4 h-4 shrink-0"
                            />
                            <span className="truncate">{opt.label}</span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400 shrink-0 ae-check-pop" />
                            )}
                          </span>
                          {idx < 8 && (
                            <span className="text-[10.5px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                              {shortcut(platform, String(idx + 1))}
                            </span>
                          )}
                        </button>
                      )
                    })}

                    {searchQuery.trim() &&
                      browseProvider !== 'builtin-demo' &&
                      !filteredBrowseModels.some(
                        (m) => m.id.toLowerCase() === searchQuery.trim().toLowerCase()
                      ) && (
                        <button
                          type="button"
                          onClick={() => {
                            const customId = searchQuery.trim()
                            handleSelectModel(browseProvider, { id: customId, label: customId })
                            setSearchQuery('')
                          }}
                          className="w-full px-2.5 py-2 rounded-lg text-left text-[12px] text-[#225d4e] dark:text-emerald-300 hover:bg-[#225d4e]/[0.07]"
                        >
                          使用自定义模型 “{searchQuery.trim()}”
                        </button>
                      )}
                  </>
                )}
              </div>
            </div>

            {/* Column 3: Right Independent Thinking Level Column */}
            <div className="w-[152px] shrink-0 flex flex-col">
              <div className="h-10 shrink-0 px-3 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-1 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                <span className="truncate">思考强度</span>
                {browseAvailable && (
                  <span className="truncate text-zinc-500 dark:text-zinc-300 font-medium max-w-[68px]">
                    {shortEffortModelTitle}
                  </span>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5">
                {!browseAvailable ? (
                  <div className="h-full flex items-center justify-center px-2 text-center text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    不可用
                  </div>
                ) : rightEfforts.length === 0 ? (
                  <div className="h-full flex items-center justify-center px-2 text-center text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    无独立档位
                  </div>
                ) : (
                  rightEfforts.map((effort) => {
                    const isSelected =
                      browseProvider === activeProvider && activeEffort === effort
                    return (
                      <button
                        key={effort}
                        type="button"
                        onClick={() => handleSelectEffort(effort)}
                        className={`ae-press w-full px-2.5 py-2 rounded-lg flex items-center justify-between text-[12.5px] ${
                          isSelected
                            ? 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-900 dark:text-zinc-50 font-medium'
                            : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <span>{EFFORT_LABELS[effort]}</span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400 shrink-0 ae-check-pop" />
                        )}
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
