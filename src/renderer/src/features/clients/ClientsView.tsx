import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, Bookmark, Building2, Plus, Save, Star, Trash2, UserCheck } from 'lucide-react'
import type { ClientProfile, LibraryItem } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { AddAssetModal } from '../library/AddAssetModal'
import { AssetCover, KindBadge } from '../library/AssetMedia'
import { notifyError } from '../library/capture'
import { BUTTON, DIVIDER, SURFACE } from '../library/constants'

export const ClientsView: React.FC = () => {
  const { clients, projects, libraryItems, selectedClientId, openClient, openLibrary, saveClient, deleteClient } = useWorkspaceStore()
  const [draft, setDraft] = useState<ClientProfile | null>(() => clients.find(({ id }) => id === selectedClientId) ?? clients[0] ?? null)
  const [captureClientId, setCaptureClientId] = useState<string>()

  useEffect(() => {
    const found = clients.find((c) => c.id === selectedClientId) || clients[0] || null
    setDraft(found ? structuredClone(found) : null)
    if (found && found.id !== selectedClientId) openClient(found.id)
  }, [selectedClientId, clients, openClient])

  const itemsByClient = useMemo(() => {
    const byClient = new Map<string, LibraryItem[]>()
    for (const item of libraryItems) {
      for (const id of item.linkedClientIds) {
        const items = byClient.get(id)
        if (items) items.push(item)
        else byClient.set(id, [item])
      }
    }
    return byClient
  }, [libraryItems])

  const handleNewClient = (): void => {
    const now = new Date().toISOString()
    const fresh: ClientProfile = {
      id: `client-${Date.now()}`,
      name: '新品牌客户',
      industry: '生活方式 / 消费品',
      brandTone: ['年轻质感', '极简'],
      visualKeywords: ['克制留白', '柔和自然光'],
      targetAudience: '25-35岁核心一二线消费群体',
      stakeholders: [
        {
          id: `st-${Date.now()}`,
          name: '甲方市场对接人',
          role: '市场经理',
          aestheticPref: '注重高级感与打卡出片',
          coreConcern: '传播声量与预算可控'
        }
      ],
      redlines: ['避免廉价堆砌感'],
      notes: '',
      createdAt: now,
      updatedAt: now
    }
    void saveClient(fresh).then(
      () => openClient(fresh.id),
      (error) => notifyError(error, '无法创建客户档案')
    )
  }

  const sourceClient = clients.find((c) => c.id === draft?.id) || null
  const isDirty = Boolean(draft && sourceClient && JSON.stringify(draft) !== JSON.stringify(sourceClient))

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left Client List */}
      <div className="w-[270px] shrink-0 border-r border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#17181C] flex flex-col">
        <div className="px-4 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between">
          <div>
            <div className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
              客户大脑
            </div>
            <div className="text-[11px] text-zinc-400">私域品牌档案自动注入每次 AI 策略</div>
          </div>
          <button
            onClick={handleNewClient}
            className="w-7 h-7 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white flex items-center justify-center transition-colors"
            title="新建客户档案"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {clients.map((c) => (
            <button
              key={c.id}
              onClick={() => openClient(c.id)}
              className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors ${
                draft?.id === c.id
                  ? 'bg-white dark:bg-[#22242B] shadow-xs border border-black/[0.07] dark:border-white/[0.09]'
                  : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {c.name}
                </span>
                <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                  {projects.filter((p) => p.clientId === c.id).length} 项目
                  {!!itemsByClient.get(c.id)?.length && ` · ${itemsByClient.get(c.id)?.length} 灵感`}
                </span>
              </span>
              <span className="block text-[11px] text-zinc-400 mt-0.5 truncate">{c.industry}</span>
              <span className="flex flex-wrap gap-1 mt-1.5">
                {c.brandTone.slice(0, 3).map((t) => (
                  <span
                    key={t}
                    className="px-1.5 py-0.5 rounded bg-[#225d4e]/10 dark:bg-emerald-500/15 text-[#225d4e] dark:text-emerald-300 text-[10px]"
                  >
                    {t}
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Right Detail Editor */}
      <div className="min-w-0 flex-1 overflow-y-auto px-8 py-6">
        {!draft ? (
          <div className="h-full flex flex-col items-center justify-center text-zinc-400">
            <Building2 className="w-10 h-10 mb-2 opacity-30" />
            <p className="text-[13px]">选择一个客户档案或点击左上角新建</p>
          </div>
        ) : (
          <div className="max-w-3xl space-y-6 selectable">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[20px] font-semibold text-zinc-900 dark:text-zinc-100">
                  {draft.name}
                </h2>
                <p className="text-[12px] text-zinc-400 mt-0.5">
                  保存后将自动同步至所有关联项目的 `.ae-context/client-brain.md` 供本地 Agent 读取
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
                    有未保存修改
                  </span>
                )}
                <button
                  onClick={() => {
                    if (window.confirm(`确定删除客户「${draft.name}」吗？`)) {
                      void deleteClient(draft.id)
                    }
                  }}
                  title="删除客户档案"
                  className="px-2.5 py-1.5 rounded-lg text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-red-600 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => void saveClient(draft)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-[12.5px] font-medium shadow-xs transition-colors ${
                    isDirty
                      ? 'bg-[#225d4e] hover:bg-[#1b4b3e] ring-2 ring-[#225d4e]/25'
                      : 'bg-[#225d4e]/85 hover:bg-[#225d4e]'
                  }`}
                >
                  <Save className="w-3.5 h-3.5" />
                  {isDirty ? '保存修改' : '已同步保存'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="客户 / 品牌名称">
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[13px] outline-none focus:border-[#225d4e]"
                />
              </Field>
              <Field label="所属行业">
                <input
                  value={draft.industry}
                  onChange={(e) => setDraft({ ...draft, industry: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[13px] outline-none focus:border-[#225d4e]"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="品牌调性关键词（逗号分隔）">
                <input
                  value={draft.brandTone.join('，')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      brandTone: e.target.value
                        .split(/[,，、]/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[13px] outline-none"
                />
              </Field>
              <Field label="视觉与材质偏好（逗号分隔）">
                <input
                  value={draft.visualKeywords.join('，')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      visualKeywords: e.target.value
                        .split(/[,，、]/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[13px] outline-none"
                />
              </Field>
            </div>

            <Field label="核心目标人群画像">
              <textarea
                rows={2}
                value={draft.targetAudience}
                onChange={(e) => setDraft({ ...draft, targetAudience: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[13px] outline-none leading-relaxed"
              />
            </Field>

            {/* Stakeholders */}
            <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1C1D22] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
                  <UserCheck className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                  关键决策人与审美偏好（客策核心情报）
                </div>
                <button
                  onClick={() =>
                    setDraft({
                      ...draft,
                      stakeholders: [
                        ...draft.stakeholders,
                        {
                          id: `st-${Date.now()}`,
                          name: '新对接人',
                          role: '职务',
                          aestheticPref: '',
                          coreConcern: ''
                        }
                      ]
                    })
                  }
                  className="text-[11.5px] font-medium text-[#225d4e] dark:text-emerald-400 hover:underline"
                >
                  + 添加决策人
                </button>
              </div>
              <div className="space-y-3">
                {draft.stakeholders.map((st, idx) => (
                  <div
                    key={st.id}
                    className="rounded-xl bg-zinc-50 dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.07] p-3 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <label className="flex-1 space-y-1">
                        <span className="text-[10.5px] text-zinc-400">姓名</span>
                        <input
                          value={st.name}
                          onChange={(e) => {
                            const list = [...draft.stakeholders]
                            list[idx] = { ...st, name: e.target.value }
                            setDraft({ ...draft, stakeholders: list })
                          }}
                          placeholder="姓名"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12.5px] outline-none focus:border-[#225d4e]"
                        />
                      </label>
                      <label className="flex-1 space-y-1">
                        <span className="text-[10.5px] text-zinc-400">职位角色</span>
                        <input
                          value={st.role}
                          onChange={(e) => {
                            const list = [...draft.stakeholders]
                            list[idx] = { ...st, role: e.target.value }
                            setDraft({ ...draft, stakeholders: list })
                          }}
                          placeholder="职位角色"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12.5px] outline-none focus:border-[#225d4e]"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            stakeholders: draft.stakeholders.filter((s) => s.id !== st.id)
                          })
                        }
                        title="移除决策人"
                        className="mt-4 p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10.5px] text-zinc-400">审美 / 调性偏好</span>
                        <input
                          value={st.aestheticPref}
                          onChange={(e) => {
                            const list = [...draft.stakeholders]
                            list[idx] = { ...st, aestheticPref: e.target.value }
                            setDraft({ ...draft, stakeholders: list })
                          }}
                          placeholder="审美/调性偏好"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12.5px] outline-none focus:border-[#225d4e]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10.5px] text-zinc-400">考核 / 核心关切</span>
                        <input
                          value={st.coreConcern}
                          onChange={(e) => {
                            const list = [...draft.stakeholders]
                            list[idx] = { ...st, coreConcern: e.target.value }
                            setDraft({ ...draft, stakeholders: list })
                          }}
                          placeholder="考核/核心关切"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12.5px] outline-none focus:border-[#225d4e]"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Redlines */}
            <div className="rounded-xl border border-amber-500/25 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4" />
                品牌红线与绝对雷区（每行一条）
              </div>
              <textarea
                rows={3}
                value={draft.redlines.join('\n')}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    redlines: e.target.value.split('\n').filter((l) => l.trim().length > 0)
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-amber-500/20 bg-white/80 dark:bg-black/20 text-[12.5px] outline-none leading-relaxed"
              />
            </div>

            <Field label="AE 私域复盘与沟通习惯备注">
              <textarea
                rows={3}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="记录打样习惯、付款节奏、上次合作踩坑经验…"
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1D22] text-[13px] outline-none leading-relaxed"
              />
            </Field>
            <ClientAssets
              items={itemsByClient.get(draft.id) ?? []}
              onCreate={() => setCaptureClientId(draft.id)}
              onView={(assetId) => openLibrary({ clientId: draft.id, assetId, scope: 'library' })}
            />
          </div>
        )}
      </div>
      {captureClientId && (
        <AddAssetModal
          defaultTab="note" presetClientIds={[captureClientId]}
          onClose={() => setCaptureClientId(undefined)}
          onCreated={() => setCaptureClientId(undefined)}
        />
      )}
    </div>
  )
}

function ClientAssets({ items, onCreate, onView }: {
  items: LibraryItem[]
  onCreate: () => void
  onView: (assetId?: string) => void
}) {
  const visible = [...items].sort((a, b) =>
    Number(b.isStarred) - Number(a.isStarred) || b.updatedAt.localeCompare(a.updatedAt)
  ).slice(0, 6)

  return (
    <section className={`@container/client-assets space-y-3 rounded-xl p-4 ${SURFACE}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
            <Bookmark className="size-4 text-[#225d4e] dark:text-emerald-300" />
            关联灵感与案例 <span className="text-[11px] font-normal tabular-nums text-zinc-500 dark:text-zinc-400">{items.length} 项</span>
          </h3>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">实时联动个人资产库，无需手动保存档案</p>
        </div>
        <button type="button" className={BUTTON} onClick={onCreate}><Plus className="size-3.5" />为该品牌记一条灵感</button>
      </div>
      {visible.length ? (
        <div className="grid grid-cols-1 gap-2 @[340px]/client-assets:grid-cols-2 @[550px]/client-assets:grid-cols-3">
          {visible.map((item) => (
            <button
              type="button" key={item.id} onClick={() => onView(item.id)}
              className={`flex min-w-0 items-center gap-2 rounded-lg border p-1.5 text-left hover:border-[#225d4e]/55 dark:hover:border-emerald-400/55 ${DIVIDER}`}
            >
              <span className="size-11 shrink-0 overflow-hidden rounded-md"><AssetCover item={item} compact /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium" title={item.title}>{item.title}</span>
                <span className="mt-1 flex items-center gap-1">
                  <KindBadge kind={item.kind} />
                  {item.isStarred && <Star className="size-3 fill-amber-400 text-amber-500" aria-label="精选" />}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : <p className="rounded-lg bg-black/[0.035] p-2.5 text-xs text-zinc-500 dark:text-zinc-400 dark:bg-white/[0.045]">暂无关联灵感，可以记下一个提案构想或关联已有资产。</p>}
      {visible.length > 0 && <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-[#225d4e] hover:underline dark:text-emerald-300" onClick={() => onView()}>
        在资产库查看全部 <ArrowRight className="size-3.5" />
      </button>}
    </section>
  )
}

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
      {label}
    </label>
    {children}
  </div>
)
