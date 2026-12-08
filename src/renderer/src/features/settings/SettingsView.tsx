import React, { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Cpu,
  Loader2,
  Monitor,
  Moon,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Sun,
  XCircle
} from 'lucide-react'
import { AI_CAPABILITY_META } from '@shared/presets'
import type {
  AICapability,
  AIProviderKind,
  AISettings,
  ProviderTestResult
} from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

const ALL_PROVIDER_OPTIONS: Array<{ kind: AIProviderKind; label: string }> = [
  { kind: 'local-antigravity', label: 'Google Antigravity (本地 Agent)' },
  { kind: 'local-codex', label: 'OpenAI Codex (本地 Agent)' },
  { kind: 'local-claude-code', label: 'Claude Code (本地 Agent)' },
  { kind: 'local-kimi-code', label: 'Kimi Code (本地 Agent)' },
  { kind: 'api-openai-compat', label: 'OpenAI 兼容 API' },
  { kind: 'api-anthropic', label: 'Anthropic Claude API' },
  { kind: 'api-gemini', label: 'Google Gemini API' },
  { kind: 'api-image', label: '独立生图模型 API' },
  { kind: 'builtin-demo', label: '内置离线推演兜底' }
]

export const SettingsView: React.FC = () => {
  const { settings, detections, dataDir, updateSettings, refreshDetections, notify } =
    useWorkspaceStore()
  const [draft, setDraft] = useState<AISettings | null>(settings)
  const [testingKind, setTestingKind] = useState<AIProviderKind | null>(null)
  const [testResults, setTestResults] = useState<Partial<Record<AIProviderKind, ProviderTestResult>>>({})

  useEffect(() => {
    if (settings) setDraft(structuredClone(settings))
  }, [settings])

  if (!draft) return null

  const localDetections = detections.filter((d) => d.category === 'local-agent')
  const apiDetections = detections.filter((d) => d.category === 'api')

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
        res.ok ? `连通测试成功 (${res.latencyMs}ms)` : `连通失败：${res.message}`,
        res.ok ? 'success' : 'error'
      )
    } finally {
      setTestingKind(null)
    }
  }

  return (
    <div className="h-full overflow-y-auto px-8 py-7 selectable">
      <div className="max-w-5xl mx-auto space-y-7">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              AI 本地 Agent、模型路由与外观设置
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              优先接入本机已订阅的 AI Agent（Antigravity / Codex 等），API 与生图模型独立作为后备和专用通道
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Theme Switcher */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.05]">
              {(
                [
                  { key: 'system', label: '跟随系统', icon: <Monitor className="w-3 h-3" /> },
                  { key: 'light', label: '浅色', icon: <Sun className="w-3 h-3" /> },
                  { key: 'dark', label: '深色', icon: <Moon className="w-3 h-3" /> }
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  onClick={() => {
                    const next = { ...draft, theme: t.key }
                    setDraft(next)
                    void updateSettings(next)
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] transition-all ${
                    draft.theme === t.key
                      ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-medium shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => void refreshDetections()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[12.5px] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重新探测
            </button>
            <button
              onClick={() => void updateSettings(draft)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12.5px] font-medium shadow-xs"
            >
              <Save className="w-3.5 h-3.5" />
              保存设置
            </button>
          </div>
        </div>

        {/* Section 1: Local Agents */}
        <section className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1C1D22] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
              <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
                1. 优先通道：本地 AI Agent（零额外 API 门槛）
              </h2>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium">
              已适配 Antigravity ACP / CLI 与 Codex JSONL 流
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {localDetections.map((det) => {
              const cfg = draft.providers[det.kind]
              const tr = testResults[det.kind]
              return (
                <div
                  key={det.kind}
                  className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/70 dark:bg-white/[0.02] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {det.available ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                      <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {det.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        disabled={testingKind !== null}
                        onClick={() => void handleTestProvider(det.kind)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#1C1D22] hover:border-[#225d4e] text-[11px] text-zinc-700 dark:text-zinc-200 disabled:opacity-45"
                      >
                        {testingKind === det.kind ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        测试连接
                      </button>
                      <label className="inline-flex items-center gap-1 text-[11.5px] text-zinc-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfg?.enabled ?? false}
                          onChange={(e) => patchProvider(det.kind, { enabled: e.target.checked })}
                          className="accent-[#225d4e]"
                        />
                        启用
                      </label>
                    </div>
                  </div>

                  <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    {det.statusMessage}
                    {det.executablePath && (
                      <div className="font-mono text-[10.5px] text-zinc-400 mt-0.5 truncate">
                        {det.executablePath}
                      </div>
                    )}
                  </div>

                  {tr && (
                    <div
                      className={`text-[11px] px-2.5 py-1.5 rounded-lg ${
                        tr.ok
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {tr.ok ? '✓ ' : '✕ '}
                      {tr.message} ({tr.latencyMs}ms)
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      value={cfg?.customBinaryPath || ''}
                      onChange={(e) =>
                        patchProvider(det.kind, { customBinaryPath: e.target.value })
                      }
                      placeholder="自定义 CLI 路径（可选）"
                      className="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#141518] text-[11.5px] font-mono outline-none"
                    />
                    <input
                      value={cfg?.extraArgs || ''}
                      onChange={(e) => patchProvider(det.kind, { extraArgs: e.target.value })}
                      placeholder="附加启动参数（可选）"
                      className="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#141518] text-[11.5px] font-mono outline-none"
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Section 2: Capability-based Model Routing Matrix */}
        <section className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1C1D22] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
            <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
              2. 按任务用途分流路由（文本、研究、生图、报价独立配置）
            </h2>
          </div>

          <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] overflow-hidden">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-zinc-50 dark:bg-white/[0.04] border-b border-black/[0.07] dark:border-white/[0.08] text-zinc-500">
                  <th className="py-2.5 px-3.5 font-medium w-[260px]">任务角色</th>
                  <th className="py-2.5 px-3 font-medium">首选引擎 (Primary)</th>
                  <th className="py-2.5 px-3 font-medium">自动降级后备 (Fallback)</th>
                  <th className="py-2.5 px-3 font-medium w-[170px]">子模型覆盖（可选）</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {(Object.keys(AI_CAPABILITY_META) as AICapability[]).map((cap) => {
                  const meta = AI_CAPABILITY_META[cap]
                  const rule = draft.routing[cap]
                  return (
                    <tr key={cap}>
                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">{meta.description}</div>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={rule.primary}
                          onChange={(e) =>
                            patchRouting(cap, { primary: e.target.value as AIProviderKind })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] outline-none"
                        >
                          {ALL_PROVIDER_OPTIONS.map((opt) => (
                            <option key={opt.kind} value={opt.kind}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={rule.fallback}
                          onChange={(e) =>
                            patchRouting(cap, { fallback: e.target.value as AIProviderKind })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] outline-none"
                        >
                          {ALL_PROVIDER_OPTIONS.map((opt) => (
                            <option key={opt.kind} value={opt.kind}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <input
                          value={rule.modelOverride || ''}
                          onChange={(e) => patchRouting(cap, { modelOverride: e.target.value })}
                          placeholder="默认"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12px] font-mono outline-none"
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 3: Direct API & Image Gen Fallback */}
        <section className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1C1D22] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
            <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
              3. 后备 Direct API 与独立生图通道（本地存储，绝不上传）
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {apiDetections.map((det) => {
              const cfg = draft.providers[det.kind]
              const tr = testResults[det.kind]
              return (
                <div
                  key={det.kind}
                  className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/70 dark:bg-white/[0.02] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {det.label}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        disabled={testingKind !== null}
                        onClick={() => void handleTestProvider(det.kind)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#1C1D22] hover:border-[#225d4e] text-[11px] text-zinc-700 dark:text-zinc-200 disabled:opacity-45"
                      >
                        {testingKind === det.kind ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        测试
                      </button>
                      <label className="inline-flex items-center gap-1 text-[11.5px] text-zinc-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfg?.enabled ?? false}
                          onChange={(e) => patchProvider(det.kind, { enabled: e.target.checked })}
                          className="accent-[#225d4e]"
                        />
                        启用
                      </label>
                    </div>
                  </div>

                  {tr && (
                    <div
                      className={`text-[11px] px-2.5 py-1.5 rounded-lg ${
                        tr.ok
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {tr.ok ? '✓ ' : '✕ '}
                      {tr.message} ({tr.latencyMs}ms)
                    </div>
                  )}

                  <div className="space-y-2">
                    <input
                      value={cfg?.baseUrl || ''}
                      onChange={(e) => patchProvider(det.kind, { baseUrl: e.target.value })}
                      placeholder="Base URL"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#141518] text-[11.5px] font-mono outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="password"
                        value={cfg?.apiKey || ''}
                        onChange={(e) => patchProvider(det.kind, { apiKey: e.target.value })}
                        placeholder="API Key"
                        className="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#141518] text-[11.5px] font-mono outline-none"
                      />
                      <input
                        value={cfg?.defaultModel || ''}
                        onChange={(e) => patchProvider(det.kind, { defaultModel: e.target.value })}
                        placeholder="默认模型名"
                        className="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#141518] text-[11.5px] font-mono outline-none"
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="text-[11.5px] text-zinc-400 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
            Local-First 数据目录：<span className="font-mono">{dataDir}</span>
          </div>
        </section>
      </div>
    </div>
  )
}
