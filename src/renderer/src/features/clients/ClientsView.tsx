import React, { useEffect, useState } from 'react'
import { AlertTriangle, Building2, Plus, Save, Trash2, UserCheck } from 'lucide-react'
import type { ClientProfile } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

export const ClientsView: React.FC = () => {
  const { clients, projects, saveClient, deleteClient } = useWorkspaceStore()
  const [selectedId, setSelectedId] = useState<string | null>(clients[0]?.id ?? null)
  const [draft, setDraft] = useState<ClientProfile | null>(clients[0] ?? null)

  useEffect(() => {
    const found = clients.find((c) => c.id === selectedId) || clients[0] || null
    setDraft(found ? structuredClone(found) : null)
    if (found && found.id !== selectedId) {
      setSelectedId(found.id)
    }
  }, [selectedId, clients])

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
    setDraft(fresh)
    setSelectedId(fresh.id)
    void saveClient(fresh)
  }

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
              onClick={() => setSelectedId(c.id)}
              className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors ${
                draft?.id === c.id
                  ? 'bg-white dark:bg-[#22242B] shadow-xs border border-black/[0.07] dark:border-white/[0.09]'
                  : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {c.name}
                </div>
                <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                  {projects.filter((p) => p.clientId === c.id).length} 项目
                </span>
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5 truncate">{c.industry}</div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {c.brandTone.slice(0, 3).map((t) => (
                  <span
                    key={t}
                    className="px-1.5 py-0.5 rounded bg-[#225d4e]/10 text-[#225d4e] dark:text-emerald-300 text-[10px]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right Detail Editor */}
      <div className="flex-1 overflow-y-auto px-8 py-6">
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
                <button
                  onClick={() => {
                    if (window.confirm(`确定删除客户「${draft.name}」吗？`)) {
                      void deleteClient(draft.id)
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-[12px] text-zinc-500 hover:text-red-600 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => void saveClient(draft)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12.5px] font-medium shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  保存档案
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
              <div className="space-y-2.5">
                {draft.stakeholders.map((st, idx) => (
                  <div
                    key={st.id}
                    className="grid grid-cols-12 gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.06]"
                  >
                    <input
                      value={st.name}
                      onChange={(e) => {
                        const list = [...draft.stakeholders]
                        list[idx] = { ...st, name: e.target.value }
                        setDraft({ ...draft, stakeholders: list })
                      }}
                      placeholder="姓名"
                      className="col-span-2 px-2 py-1 rounded bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12px]"
                    />
                    <input
                      value={st.role}
                      onChange={(e) => {
                        const list = [...draft.stakeholders]
                        list[idx] = { ...st, role: e.target.value }
                        setDraft({ ...draft, stakeholders: list })
                      }}
                      placeholder="职位角色"
                      className="col-span-2 px-2 py-1 rounded bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12px]"
                    />
                    <input
                      value={st.aestheticPref}
                      onChange={(e) => {
                        const list = [...draft.stakeholders]
                        list[idx] = { ...st, aestheticPref: e.target.value }
                        setDraft({ ...draft, stakeholders: list })
                      }}
                      placeholder="审美/调性偏好"
                      className="col-span-4 px-2 py-1 rounded bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12px]"
                    />
                    <input
                      value={st.coreConcern}
                      onChange={(e) => {
                        const list = [...draft.stakeholders]
                        list[idx] = { ...st, coreConcern: e.target.value }
                        setDraft({ ...draft, stakeholders: list })
                      }}
                      placeholder="考核/核心关切"
                      className="col-span-3 px-2 py-1 rounded bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.1] text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          stakeholders: draft.stakeholders.filter((s) => s.id !== st.id)
                        })
                      }
                      title="移除决策人"
                      className="col-span-1 flex items-center justify-center text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
          </div>
        )}
      </div>
    </div>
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
