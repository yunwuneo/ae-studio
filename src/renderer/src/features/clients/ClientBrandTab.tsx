import React, { useState } from 'react'
import { ArrowRight, ExternalLink, Plus, Trash2 } from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type {
  BrandColorSwatch,
  ClientChannel,
  ClientCooperationStatus,
  ClientProfile,
  EventType,
  Project
} from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import {
  BRAND_TIER_PRESETS,
  CLIENT_BTN_GHOST,
  CLIENT_DIVIDER,
  CLIENT_INPUT,
  CLIENT_TEXTAREA,
  COOPERATION_STATUS_META
} from './clientConstants'
import { ClientChipEditor } from './ClientChipEditor'

interface Props {
  draft: ClientProfile
  projects: Project[]
  onUpdate: (
    updater: Partial<ClientProfile> | ((prev: ClientProfile) => ClientProfile),
    immediate?: boolean
  ) => void
  onOpenNewProject: () => void
}

const CHANNEL_PLATFORM_PRESETS = ['小红书', '品牌官网', '微信公众号', '抖音', 'Instagram', '微博']

export const ClientBrandTab: React.FC<Props> = ({
  draft,
  projects,
  onUpdate,
  onOpenNewProject
}) => {
  const { selectProject } = useWorkspaceStore()
  const [newColorHex, setNewColorHex] = useState('#225D4E')
  const [newColorName, setNewColorName] = useState('')
  const [newColorUsage, setNewColorUsage] = useState('')

  const [newChPlatform, setNewChPlatform] = useState('小红书')
  const [newChHandle, setNewChHandle] = useState('')
  const [newChUrl, setNewChUrl] = useState('')

  const toggleEventType = (type: EventType): void => {
    const exists = draft.preferredEventTypes.includes(type)
    const next = exists
      ? draft.preferredEventTypes.filter((t) => t !== type)
      : [...draft.preferredEventTypes, type]
    onUpdate({ preferredEventTypes: next }, true)
  }

  const handleAddColor = (): void => {
    const hex = newColorHex.trim()
    const name = newColorName.trim() || hex.toUpperCase()
    if (!hex) return
    const swatch: BrandColorSwatch = {
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      hex: hex.startsWith('#') ? hex.toUpperCase() : `#${hex.toUpperCase()}`,
      usage: newColorUsage.trim()
    }
    onUpdate({ brandColors: [...draft.brandColors, swatch] }, true)
    setNewColorName('')
    setNewColorUsage('')
  }

  const handleAddChannel = (): void => {
    if (!newChPlatform.trim() && !newChHandle.trim()) return
    const ch: ClientChannel = {
      id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      platform: newChPlatform.trim() || '官网',
      handle: newChHandle.trim() || newChUrl.trim(),
      url: newChUrl.trim()
    }
    onUpdate({ channels: [...draft.channels, ch] }, true)
    setNewChHandle('')
    setNewChUrl('')
  }

  return (
    <div className="max-w-[1120px] mx-auto px-6 py-7">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-10 items-start">
        {/* ==================== LEFT MAIN EDITORIAL COLUMN ==================== */}
        <div className="space-y-8 min-w-0">
          {/* Section 1: Brand Identity & Positioning */}
          <section className="space-y-4">
            <SectionHeader title="基础身份与商业定位" />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="客户 / 品牌名称">
                <input
                  value={draft.name}
                  onChange={(e) => onUpdate({ name: e.target.value })}
                  className={`${CLIENT_INPUT} w-full font-medium`}
                />
              </Field>
              <Field label="英文名 / 简称">
                <input
                  value={draft.englishName}
                  onChange={(e) => onUpdate({ englishName: e.target.value })}
                  placeholder="例如：SONGJIAN"
                  className={`${CLIENT_INPUT} w-full`}
                />
              </Field>
              <Field label="所属行业">
                <input
                  value={draft.industry}
                  onChange={(e) => onUpdate({ industry: e.target.value })}
                  className={`${CLIENT_INPUT} w-full`}
                />
              </Field>
              <Field label="品牌定位 / 价位带">
                <input
                  list="ae-client-tier-list"
                  value={draft.brandTier}
                  onChange={(e) => onUpdate({ brandTier: e.target.value })}
                  placeholder="例如：轻奢设计师品牌（客单价 ¥500–¥1200）"
                  className={`${CLIENT_INPUT} w-full`}
                />
                <datalist id="ae-client-tier-list">
                  {BRAND_TIER_PRESETS.map((tier) => (
                    <option key={tier} value={tier} />
                  ))}
                </datalist>
              </Field>
            </div>

            <Field label="合作状态">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[12px]">
                {(['active', 'pitching', 'prospect', 'paused'] as ClientCooperationStatus[]).map(
                  (status) => {
                    const meta = COOPERATION_STATUS_META[status]
                    const active = draft.cooperationStatus === status
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => onUpdate({ cooperationStatus: status }, true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md transition-colors ${
                          active
                            ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        <span>{meta.label}</span>
                      </button>
                    )
                  }
                )}
              </div>
            </Field>

            <Field label="品牌核心定位与价值主张">
              <textarea
                rows={3}
                value={draft.positioning}
                onChange={(e) => onUpdate({ positioning: e.target.value })}
                placeholder="提炼品牌核心故事、区别于竞品的独特气质与线下体验目标…"
                className={`${CLIENT_TEXTAREA} w-full`}
              />
            </Field>

            <Field label="核心产品线 / 明星 SKU">
              <ClientChipEditor
                values={draft.coreProducts}
                onChange={(coreProducts) => onUpdate({ coreProducts }, true)}
                placeholder="输入产品或系列名按回车添加…"
              />
            </Field>
          </section>

          {/* Section 2: Brand DNA, Visuals & VI Swatches */}
          <section className={`pt-7 border-t ${CLIENT_DIVIDER} space-y-4`}>
            <SectionHeader title="品牌调性与视觉 DNA" />

            <Field label="品牌调性关键词">
              <ClientChipEditor
                values={draft.brandTone}
                onChange={(brandTone) => onUpdate({ brandTone }, true)}
                tone="accent"
                placeholder="输入调性关键词按回车…"
                suggestions={['克制极简', '先锋科技', '东方美学', '松弛疗愈', '户外探索', '高级质感']}
              />
            </Field>

            <Field label="视觉、材质与灯光偏好">
              <ClientChipEditor
                values={draft.visualKeywords}
                onChange={(visualKeywords) => onUpdate({ visualKeywords }, true)}
                placeholder="输入材质/光影/视觉关键词按回车…"
                suggestions={['原木肌理', '微水泥', '拉丝铝型材', '2700K暖光', '半透亚克力', '极简留白']}
              />
            </Field>

            {/* Brand VI Color Swatches */}
            <Field label="品牌 VI 标准色板">
              <div className="space-y-2.5">
                {draft.brandColors.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {draft.brandColors.map((sw, idx) => (
                      <div
                        key={sw.id}
                        className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg border ${CLIENT_DIVIDER} bg-white dark:bg-[#17181B]`}
                      >
                        <label className="relative w-7 h-7 rounded-md border border-black/[0.12] dark:border-white/[0.15] shrink-0 cursor-pointer overflow-hidden">
                          <span
                            className="block w-full h-full"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <input
                            type="color"
                            value={/^#[0-9a-fA-F]{6}$/.test(sw.hex) ? sw.hex : '#225d4e'}
                            onChange={(e) => {
                              const next = [...draft.brandColors]
                              next[idx] = { ...sw, hex: e.target.value.toUpperCase() }
                              onUpdate({ brandColors: next })
                            }}
                            className="sr-only"
                          />
                        </label>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <input
                              value={sw.name}
                              onChange={(e) => {
                                const next = [...draft.brandColors]
                                next[idx] = { ...sw, name: e.target.value }
                                onUpdate({ brandColors: next })
                              }}
                              className="bg-transparent text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100 outline-none w-24 truncate"
                              placeholder="色名"
                            />
                            <input
                              value={sw.hex}
                              onChange={(e) => {
                                const next = [...draft.brandColors]
                                next[idx] = { ...sw, hex: e.target.value.toUpperCase() }
                                onUpdate({ brandColors: next })
                              }}
                              className="bg-transparent text-[11px] font-mono tabular-nums text-zinc-400 outline-none w-20"
                            />
                          </div>
                          <input
                            value={sw.usage}
                            onChange={(e) => {
                              const next = [...draft.brandColors]
                              next[idx] = { ...sw, usage: e.target.value }
                              onUpdate({ brandColors: next })
                            }}
                            placeholder="用途（主色 / 辅色 / 点缀）"
                            className="w-full bg-transparent text-[11px] text-zinc-500 dark:text-zinc-400 outline-none truncate"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdate(
                              {
                                brandColors: draft.brandColors.filter((c) => c.id !== sw.id)
                              },
                              true
                            )
                          }
                          aria-label={`删除颜色 ${sw.name}`}
                          className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-rose-500 transition-opacity shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="relative w-7 h-7 rounded-md border border-black/[0.14] dark:border-white/[0.16] shrink-0 cursor-pointer overflow-hidden">
                    <span
                      className="block w-full h-full"
                      style={{ backgroundColor: newColorHex }}
                    />
                    <input
                      type="color"
                      value={newColorHex}
                      onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                      className="sr-only"
                    />
                  </label>
                  <input
                    value={newColorName}
                    onChange={(e) => setNewColorName(e.target.value)}
                    placeholder="色名（如：松木绿）"
                    className={`${CLIENT_INPUT} h-7 py-0 w-32 text-[12px]`}
                  />
                  <input
                    value={newColorUsage}
                    onChange={(e) => setNewColorUsage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        handleAddColor()
                      }
                    }}
                    placeholder="用途说明（可选）"
                    className={`${CLIENT_INPUT} h-7 py-0 flex-1 min-w-[120px] text-[12px]`}
                  />
                  <button
                    type="button"
                    onClick={handleAddColor}
                    className="h-7 px-2.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加色板
                  </button>
                </div>
              </div>
            </Field>

            <Field label="核心目标客群">
              <textarea
                rows={2}
                value={draft.targetAudience}
                onChange={(e) => onUpdate({ targetAudience: e.target.value })}
                placeholder="年龄段、城市层级、消费习惯、社媒内容偏好…"
                className={`${CLIENT_TEXTAREA} w-full`}
              />
            </Field>
          </section>

          {/* Section 3: Collaboration & Approval Flow */}
          <section className={`pt-7 border-t ${CLIENT_DIVIDER} space-y-4`}>
            <SectionHeader title="审批流程与 AE 私域备忘" />

            <Field label="审批链条、打样与付款习惯">
              <textarea
                rows={2}
                value={draft.approvalFlow}
                onChange={(e) => onUpdate({ approvalFlow: e.target.value })}
                placeholder="例如：市场总监初审 → 老板终审 → 提前14天寄送材质色板确认；付款账期 50%+50%…"
                className={`${CLIENT_TEXTAREA} w-full`}
              />
            </Field>

            <Field label="AE 协作备注与隐性规律">
              <textarea
                rows={3}
                value={draft.notes}
                onChange={(e) => onUpdate({ notes: e.target.value })}
                placeholder="沟通禁忌、比稿节奏、甲方内部政治关系、长期合作经验…"
                className={`${CLIENT_TEXTAREA} w-full`}
              />
            </Field>
          </section>
        </div>

        {/* ==================== RIGHT METADATA RAIL ==================== */}
        <aside className={`space-y-7 lg:border-l lg:pl-7 ${CLIENT_DIVIDER}`}>
          {/* Offline Event Preferences */}
          <section className="space-y-3.5">
            <SectionHeader title="线下活动偏好基准" />

            <Field label="高频活动场景">
              <div className="flex flex-wrap gap-1.5">
                {(['popup', 'roadshow', 'booth'] as EventType[]).map((type) => {
                  const active = draft.preferredEventTypes.includes(type)
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => toggleEventType(type)}
                      className={`px-2.5 py-1 rounded-md border text-[12px] transition-colors ${
                        active
                          ? 'border-[#225d4e]/40 bg-[#225d4e]/[0.09] text-[#225d4e] dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300 font-medium'
                          : 'border-black/[0.08] dark:border-white/[0.1] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {EVENT_DOMAIN_PRESETS[type].shortLabel}
                    </button>
                  )
                })}
              </div>
            </Field>

            <Field label="常规单场预算区间">
              <input
                value={draft.typicalBudgetRange}
                onChange={(e) => onUpdate({ typicalBudgetRange: e.target.value })}
                placeholder="例如：25–45 万（不含场租）"
                className={`${CLIENT_INPUT} w-full tabular-nums`}
              />
            </Field>

            <Field label="高频落地城市 / 商圈">
              <ClientChipEditor
                values={draft.preferredCities}
                onChange={(preferredCities) => onUpdate({ preferredCities }, true)}
                placeholder="输入城市/商圈按回车…"
              />
            </Field>

            <Field label="偏好场地类型">
              <ClientChipEditor
                values={draft.preferredVenues}
                onChange={(preferredVenues) => onUpdate({ preferredVenues }, true)}
                placeholder="例如：高端中庭、独栋洋房…"
              />
            </Field>
          </section>

          {/* Official Channels */}
          <section className={`pt-6 border-t ${CLIENT_DIVIDER} space-y-3`}>
            <SectionHeader title="官方阵地与社媒入口" />

            {draft.channels.length > 0 && (
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] border-t border-black/[0.06] dark:border-white/[0.07]">
                {draft.channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="group py-2 flex items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-zinc-400 shrink-0 w-16 truncate">{ch.platform}</span>
                      <span className="text-zinc-800 dark:text-zinc-200 truncate">{ch.handle}</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {ch.url && /^https?:\/\//i.test(ch.url) && (
                        <button
                          type="button"
                          onClick={() => void window.aeStudio.openExternal(ch.url)}
                          title="打开链接"
                          className="p-1 text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate(
                            { channels: draft.channels.filter((item) => item.id !== ch.id) },
                            true
                          )
                        }
                        aria-label={`移除 ${ch.platform}`}
                        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-rose-500 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-1.5">
                <input
                  list="ae-channel-presets"
                  value={newChPlatform}
                  onChange={(e) => setNewChPlatform(e.target.value)}
                  placeholder="平台"
                  className={`${CLIENT_INPUT} h-7 py-0 px-2 text-[12px]`}
                />
                <datalist id="ae-channel-presets">
                  {CHANNEL_PLATFORM_PRESETS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
                <input
                  value={newChHandle}
                  onChange={(e) => setNewChHandle(e.target.value)}
                  placeholder="账号名 / 域名"
                  className={`${CLIENT_INPUT} h-7 py-0 px-2 text-[12px]`}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  value={newChUrl}
                  onChange={(e) => setNewChUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      handleAddChannel()
                    }
                  }}
                  placeholder="链接（可选，https://…）"
                  className={`${CLIENT_INPUT} h-7 py-0 px-2 text-[12px] flex-1`}
                />
                <button
                  type="button"
                  disabled={!newChHandle.trim() && !newChUrl.trim()}
                  onClick={handleAddChannel}
                  className="h-7 px-2.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-35 shrink-0"
                >
                  添加
                </button>
              </div>
            </div>
          </section>

          {/* Linked Projects Quick Strip */}
          <section className={`pt-6 border-t ${CLIENT_DIVIDER} space-y-2.5`}>
            <div className="flex items-center justify-between">
              <SectionHeader title={`关联项目 (${projects.length})`} />
              <button
                type="button"
                onClick={onOpenNewProject}
                className={`${CLIENT_BTN_GHOST} h-6 px-1.5 py-0 text-[11.5px] text-[#225d4e] dark:text-emerald-300`}
              >
                <Plus className="w-3 h-3" />
                新建
              </button>
            </div>

            {projects.length === 0 ? (
              <p className="text-[12px] text-zinc-400">暂无关联活动项目</p>
            ) : (
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] border-t border-black/[0.06] dark:border-white/[0.07]">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectProject(p.id)}
                    className="group w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                        {EVENT_DOMAIN_PRESETS[p.eventType].shortLabel} · ¥
                        {(p.budgetMin / 10000).toFixed(0)}–{(p.budgetMax / 10000).toFixed(0)}万
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}

const SectionHeader: React.FC<{ title: string }> = ({ title }) => (
  <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight tabular-nums">
    {title}
  </h3>
)

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="space-y-1.5">
    <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
      {label}
    </label>
    {children}
  </div>
)
