import React, { useEffect, useState } from 'react'
import {
  Check,
  Compass,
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
import { ProviderLogo } from '../../components/ui/ProviderLogo'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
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

export const SettingsView: React.FC = () => {
  const {
    settings,
    detections,
    dataDir,
    onboardingDevMode,
    updateSettings,
    refreshDetections,
    reopenOnboarding,
    notify
  } = useWorkspaceStore()

  const [draft, setDraft] = useState<AISettings | null>(settings)
  const [activeTab, setActiveTab] = useState<SettingsTab>('agents')
  const [editingKind, setEditingKind] = useState<AIProviderKind | null>(null)
  const [testingKind, setTestingKind] = useState<AIProviderKind | null>(null)
  const [testResults, setTestResults] = useState<
    Partial<Record<AIProviderKind, ProviderTestResult>>
  >({})

  useEffect(() => {
    if (settings) setDraft(structuredClone(settings))
  }, [settings])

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

  const handleTestProvider = async (kind: AIProviderKind): Promise<void> => {
    await updateSettings(draft)
    setTestingKind(kind)
    try {
      const res = await window.aeStudio.testProvider(kind)
      setTestResults((prev) => ({ ...prev, [kind]: res }))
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
        const statusLabel = isLocal
          ? det.available
            ? det.version || '已就绪'
            : '未检测到'
          : cfg?.apiKey
            ? cfg.defaultModel || '已配置'
            : '未配置'

        return (
          <div
            key={det.kind}
            onClick={() => setEditingKind(det.kind)}
            className="group py-3.5 px-2 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
          >
            {/* Field 1: Brand Logo + Name + Status Dot */}
            <div className="min-w-0 flex items-center gap-2.5">
              <ProviderLogo
                kind={det.kind}
                mono={!(det.available || (!isLocal && cfg?.apiKey))}
                className={`w-4 h-4 shrink-0 ${
                  det.available || (!isLocal && cfg?.apiKey) ? '' : 'opacity-45'
                }`}
              />
              <span className="text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {det.label}
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  det.available || (!isLocal && cfg?.apiKey)
                    ? 'bg-emerald-500'
                    : 'bg-zinc-300 dark:bg-zinc-600'
                }`}
              />
            </div>

            {/* Field 2 & 3: Concise Status + Ghost Actions */}
            <div className="flex items-center gap-4 shrink-0 text-[12px]">
              {tr ? (
                <span
                  className={`inline-flex items-center gap-1 tabular-nums ${
                    tr.ok
                      ? 'text-[#225d4e] dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {tr.ok ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  <span>{tr.latencyMs}ms</span>
                </span>
              ) : (
                <span className="text-zinc-400 truncate max-w-[160px] hidden sm:inline">
                  {statusLabel}
                </span>
              )}

              <label
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={cfg?.enabled ?? false}
                  onChange={(e) => patchProvider(det.kind, { enabled: e.target.checked })}
                  className="accent-[#225d4e]"
                />
                <span>启用</span>
              </label>

              <button
                type="button"
                disabled={testingKind !== null}
                onClick={(e) => {
                  e.stopPropagation()
                  void handleTestProvider(det.kind)
                }}
                className="h-7 px-2 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
              >
                {testingKind === det.kind ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Play className="w-3 h-3" />
                )}
                <span>测试</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setEditingKind(det.kind)
                }}
                aria-label="配置参数"
                className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Sub-header (Secondary Tabs + 1 Primary CTA) */}
      <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3">
        <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[12px]">
          {(
            [
              { key: 'agents', label: '本地 Agent' },
              { key: 'routing', label: '能力路由' },
              { key: 'api', label: 'API 通道' },
              { key: 'general', label: '外观与数据' }
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                activeTab === t.key
                  ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void refreshDetections()}
            className="h-7 px-2.5 rounded-md text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>重新探测</span>
          </button>
          <button
            type="button"
            onClick={() => void updateSettings(draft)}
            className="h-7 px-3 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>保存设置</span>
          </button>
        </div>
      </div>

      {/* Local Scroll Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 selectable">
        <div className="max-w-[920px] mx-auto">
          {activeTab === 'agents' && renderProviderList(localDetections)}
          {activeTab === 'api' && renderProviderList(apiDetections)}

          {activeTab === 'routing' && (
            <div className="border-t border-black/[0.07] dark:border-white/[0.08]">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-black/[0.07] dark:border-white/[0.08] text-[11.5px] text-zinc-400">
                    <th className="py-2.5 pr-4 font-medium w-[230px]">能力槽位</th>
                    <th className="py-2.5 px-2 font-medium">首选通道</th>
                    <th className="py-2.5 px-2 font-medium">自动降级</th>
                    <th className="py-2.5 pl-2 font-medium w-[170px]">子模型覆盖</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                  {(Object.keys(AI_CAPABILITY_META) as AICapability[]).map((cap) => {
                    const meta = AI_CAPABILITY_META[cap]
                    const rule = draft.routing[cap] || {
                      capability: cap,
                      primary: 'local-antigravity' as AIProviderKind,
                      fallback: 'local-codex' as AIProviderKind
                    }
                    return (
                      <tr key={cap}>
                        <td className="py-3 pr-4 font-medium text-zinc-900 dark:text-zinc-100">
                          {meta.label}
                        </td>
                        <td className="py-3 px-2">
                          <select
                            value={rule.primary}
                            onChange={(e) =>
                              patchRouting(cap, { primary: e.target.value as AIProviderKind })
                            }
                            className="w-full h-8 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] text-[12px] outline-none focus:border-[#225d4e]"
                          >
                            {ALL_PROVIDER_OPTIONS.map((opt) => (
                              <option key={opt.kind} value={opt.kind}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-2">
                          <select
                            value={rule.fallback}
                            onChange={(e) =>
                              patchRouting(cap, { fallback: e.target.value as AIProviderKind })
                            }
                            className="w-full h-8 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] text-[12px] outline-none focus:border-[#225d4e]"
                          >
                            {ALL_PROVIDER_OPTIONS.map((opt) => (
                              <option key={opt.kind} value={opt.kind}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 pl-2">
                          <input
                            value={rule.modelOverride || ''}
                            onChange={(e) => patchRouting(cap, { modelOverride: e.target.value })}
                            placeholder="默认"
                            className="w-full h-8 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#17181B] text-[12px] font-mono outline-none focus:border-[#225d4e]"
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'general' && (
            <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              <div className="py-4 flex items-center justify-between gap-4">
                <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                  界面外观
                </span>
                <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07]">
                  {(
                    [
                      { key: 'system', label: '跟随系统', icon: <Monitor className="w-3.5 h-3.5" /> },
                      { key: 'light', label: '浅色', icon: <Sun className="w-3.5 h-3.5" /> },
                      { key: 'dark', label: '深色', icon: <Moon className="w-3.5 h-3.5" /> }
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => {
                        const next = { ...draft, theme: t.key }
                        setDraft(next)
                        void updateSettings(next)
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] transition-colors ${
                        draft.theme === t.key
                          ? 'bg-white dark:bg-[#24262C] text-zinc-900 dark:text-zinc-100 font-medium'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {t.icon}
                      {t.label}
                    </button>
                  ))}
                </div>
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
                <span className="text-[12px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                  {dataDir}
                </span>
              </div>

              <div className="py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                    新手引导
                  </div>
                  <div className="text-[11.5px] text-zinc-400">
                    重新查看核心功能、使用指引与本机 AI Agent 扫描配置
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => reopenOnboarding()}
                  className="h-7 px-3 rounded-md border border-black/[0.09] dark:border-white/[0.11] text-[12px] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/45 inline-flex items-center gap-1.5 shrink-0 transition-colors"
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
                className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 hover:border-[#225d4e]/50"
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
                className="px-3.5 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium"
              >
                保存配置
              </button>
            </>
          )
        }
      >
        {editingKind && editingDet && editingCfg && (
          <div className="space-y-4">
            <label className="flex items-center justify-between py-2 border-b border-black/[0.06] dark:border-white/[0.07] text-[13px] cursor-pointer">
              <span>启用该通道</span>
              <input
                type="checkbox"
                checked={editingCfg.enabled}
                onChange={(e) => patchProvider(editingKind, { enabled: e.target.checked })}
                className="accent-[#225d4e]"
              />
            </label>

            {editingDet.category === 'local-agent' ? (
              <>
                {editingDet.executablePath && (
                  <div className="space-y-1">
                    <div className="text-[11.5px] text-zinc-500">已探测路径</div>
                    <div className="text-[12px] font-mono text-zinc-600 dark:text-zinc-300 break-all">
                      {editingDet.executablePath}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500">
                    自定义可执行文件路径（可选）
                  </label>
                  <input
                    value={editingCfg.customBinaryPath || ''}
                    onChange={(e) =>
                      patchProvider(editingKind, { customBinaryPath: e.target.value })
                    }
                    placeholder="/opt/homebrew/bin/..."
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500">
                    附加启动参数（可选）
                  </label>
                  <input
                    value={editingCfg.extraArgs || ''}
                    onChange={(e) => patchProvider(editingKind, { extraArgs: e.target.value })}
                    placeholder="例如：--profile default"
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e]"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500">Base URL</label>
                  <input
                    value={editingCfg.baseUrl || ''}
                    onChange={(e) => patchProvider(editingKind, { baseUrl: e.target.value })}
                    placeholder="https://api.openai.com/v1"
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500">API Key</label>
                  <input
                    type="password"
                    value={editingCfg.apiKey || ''}
                    onChange={(e) => patchProvider(editingKind, { apiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11.5px] font-medium text-zinc-500">默认模型</label>
                  <input
                    value={editingCfg.defaultModel || ''}
                    onChange={(e) => patchProvider(editingKind, { defaultModel: e.target.value })}
                    placeholder="gpt-4.1"
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none focus:border-[#225d4e]"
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
