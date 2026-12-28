import React, { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Plus, Save, Search, Star, Trash2, X } from 'lucide-react'
import type { ClientProfile, LibraryItem } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { AddAssetModal } from '../library/AddAssetModal'
import { AssetCover } from '../library/AssetMedia'
import { notifyError } from '../library/capture'

type DrawerTab = 'brand' | 'stakeholders'

export const ClientsView: React.FC = () => {
  const {
    clients,
    projects,
    libraryItems,
    selectedClientId,
    openClient,
    openLibrary,
    saveClient,
    deleteClient
  } = useWorkspaceStore()

  const [query, setQuery] = useState('')
  const [drawerClientId, setDrawerClientId] = useState<string | null>(selectedClientId)
  const [draft, setDraft] = useState<ClientProfile | null>(null)
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('brand')
  const [captureClientId, setCaptureClientId] = useState<string>()

  useEffect(() => {
    if (!drawerClientId) {
      setDraft(null)
      return
    }
    const found = clients.find((c) => c.id === drawerClientId) || null
    setDraft(found ? structuredClone(found) : null)
  }, [drawerClientId, clients])

  useEffect(() => {
    if (selectedClientId && selectedClientId !== drawerClientId) {
      setDrawerClientId(selectedClientId)
    }
  }, [selectedClientId])

  const itemsByClient = useMemo(() => {
    const byClient = new Map<string, LibraryItem[]>()
    for (const item of libraryItems) {
      for (const id of item.linkedClientIds) {
        const list = byClient.get(id)
        if (list) list.push(item)
        else byClient.set(id, [item])
      }
    }
    return byClient
  }, [libraryItems])

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return clients
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.brandTone.some((t) => t.toLowerCase().includes(q))
    )
  }, [clients, query])

  const handleOpenDrawer = (id: string): void => {
    setDrawerTab('brand')
    setDrawerClientId(id)
    openClient(id)
  }

  const handleCloseDrawer = (): void => {
    setDrawerClientId(null)
    openClient(null)
  }

  const handleNewClient = (): void => {
    const now = new Date().toISOString()
    const fresh: ClientProfile = {
      id: `client-${Date.now()}`,
      name: '新品牌客户',
      industry: '生活方式 / 消费品',
      brandTone: ['年轻质感', '克制极简'],
      visualKeywords: ['克制留白', '柔和自然光'],
      targetAudience: '25-35岁一二线核心客群',
      stakeholders: [
        {
          id: `st-${Date.now()}`,
          name: '市场对接人',
          role: '市场经理',
          aestheticPref: '注重质感与出片率',
          coreConcern: '传播声量与预算可控'
        }
      ],
      redlines: ['避免廉价堆砌感'],
      notes: '',
      createdAt: now,
      updatedAt: now
    }
    void saveClient(fresh).then(
      () => handleOpenDrawer(fresh.id),
      (error) => notifyError(error, '无法创建客户档案')
    )
  }

  const sourceClient = clients.find((c) => c.id === draft?.id) || null
  const isDirty = Boolean(
    draft && sourceClient && JSON.stringify(draft) !== JSON.stringify(sourceClient)
  )
  const linkedAssets = draft ? itemsByClient.get(draft.id) ?? [] : []

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Header (1 Primary CTA) */}
      <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3">
        <div className="relative w-60 max-w-full">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索客户或行业…"
            className="w-full h-7 pl-7 pr-7 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-[#1A1C21] text-[12px] outline-none focus:border-[#225d4e]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleNewClient}
          className="h-7 px-3 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          新建客户
        </button>
      </div>

      {/* Locally Scrolling Hairline Directory (Strictly 3 Core Fields) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
        <div className="max-w-[960px] mx-auto">
          {filteredClients.length === 0 ? (
            <div className="py-24 text-center text-[13px] text-zinc-400">暂无匹配客户</div>
          ) : (
            <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {filteredClients.map((client) => {
                const projectCount = projects.filter((p) => p.clientId === client.id).length
                const assetCount = itemsByClient.get(client.id)?.length || 0
                const isOpen = drawerClientId === client.id

                return (
                  <div
                    key={client.id}
                    onClick={() => handleOpenDrawer(client.id)}
                    className={`group py-3.5 px-2 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                      isOpen
                        ? 'bg-black/[0.04] dark:bg-white/[0.05]'
                        : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    {/* Field 1: Name + Industry */}
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span className="text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                        {client.name}
                      </span>
                      <span className="text-[12px] text-zinc-400 truncate hidden sm:inline">
                        {client.industry}
                      </span>
                    </div>

                    {/* Field 2 & 3: Brand Tone (compact) + Counts (tabular-nums) */}
                    <div className="flex items-center gap-5 shrink-0 text-[12px]">
                      <span className="text-zinc-500 dark:text-zinc-400 truncate max-w-[200px] hidden md:inline">
                        {client.brandTone.slice(0, 2).join(' · ')}
                      </span>
                      <span className="text-zinc-400 tabular-nums w-28 text-right">
                        {projectCount} 项目 · {assetCount} 资产
                      </span>
                      <OverflowMenu
                        label="客户操作"
                        items={[
                          {
                            id: 'edit',
                            label: '编辑档案',
                            onSelect: () => handleOpenDrawer(client.id)
                          },
                          {
                            id: 'library',
                            label: '查看关联资产',
                            onSelect: () => openLibrary({ clientId: client.id, scope: 'library' })
                          },
                          {
                            id: 'delete',
                            label: '删除客户',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            danger: true,
                            dividerBefore: true,
                            onSelect: () => {
                              if (window.confirm(`确定删除客户「${client.name}」吗？`)) {
                                if (drawerClientId === client.id) handleCloseDrawer()
                                void deleteClient(client.id)
                              }
                            }
                          }
                        ]}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Progressive Disclosure: Right Slide-Over Client Editor Drawer */}
      <SlideOverDrawer
        open={Boolean(draft)}
        title={draft?.name || '客户档案'}
        subtitle={draft?.industry}
        widthClass="w-[520px]"
        onClose={handleCloseDrawer}
        headerActions={
          draft && (
            <OverflowMenu
              label="客户更多操作"
              items={[
                {
                  id: 'add-asset',
                  label: '为该品牌记一条灵感',
                  icon: <Plus className="w-3.5 h-3.5" />,
                  onSelect: () => setCaptureClientId(draft.id)
                },
                {
                  id: 'delete',
                  label: '删除客户档案',
                  icon: <Trash2 className="w-3.5 h-3.5" />,
                  danger: true,
                  dividerBefore: true,
                  onSelect: () => {
                    if (window.confirm(`确定删除客户「${draft.name}」吗？`)) {
                      handleCloseDrawer()
                      void deleteClient(draft.id)
                    }
                  }
                }
              ]}
            />
          )
        }
        footer={
          draft && (
            <>
              <button
                type="button"
                onClick={handleCloseDrawer}
                className="px-3 py-1.5 rounded-lg text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                关闭
              </button>
              <button
                type="button"
                disabled={!isDirty}
                onClick={() => void saveClient(draft)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-40 text-white text-[12px] font-medium transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {isDirty ? '保存修改' : '已保存'}
              </button>
            </>
          )
        }
      >
        {draft && (
          <div className="space-y-5">
            {/* Inner Secondary Tabs */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] text-[12px]">
              <button
                type="button"
                onClick={() => setDrawerTab('brand')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  drawerTab === 'brand'
                    ? 'bg-white dark:bg-[#24262C] text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                品牌与调性
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('stakeholders')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  drawerTab === 'stakeholders'
                    ? 'bg-white dark:bg-[#24262C] text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                决策人与红线 ({draft.stakeholders.length})
              </button>
            </div>

            {drawerTab === 'brand' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="客户名称">
                    <input
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none focus:border-[#225d4e]"
                    />
                  </Field>
                  <Field label="所属行业">
                    <input
                      value={draft.industry}
                      onChange={(e) => setDraft({ ...draft, industry: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[13px] outline-none focus:border-[#225d4e]"
                    />
                  </Field>
                </div>

                <Field label="品牌调性（逗号分隔）">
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
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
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
                    className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
                  />
                </Field>

                <Field label="目标人群">
                  <textarea
                    rows={2}
                    value={draft.targetAudience}
                    onChange={(e) => setDraft({ ...draft, targetAudience: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e] leading-relaxed"
                  />
                </Field>

                <Field label="AE 协作备注">
                  <textarea
                    rows={3}
                    value={draft.notes}
                    onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                    placeholder="打样习惯、付款节奏、沟通偏好…"
                    className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e] leading-relaxed"
                  />
                </Field>

                {/* Linked Assets Hairline Strip */}
                <div className="pt-4 border-t border-black/[0.07] dark:border-white/[0.08] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-zinc-700 dark:text-zinc-200 tabular-nums">
                      关联资产 ({linkedAssets.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setCaptureClientId(draft.id)}
                      className="text-[12px] text-[#225d4e] dark:text-emerald-300 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      新增
                    </button>
                  </div>

                  {linkedAssets.length > 0 ? (
                    <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] border-t border-black/[0.06] dark:border-white/[0.07]">
                      {linkedAssets.slice(0, 4).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            openLibrary({ clientId: draft.id, assetId: item.id, scope: 'library' })
                          }
                          className="w-full py-2 flex items-center gap-2.5 text-left hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <span className="w-8 h-8 rounded overflow-hidden shrink-0">
                            <AssetCover item={item} compact />
                          </span>
                          <span className="min-w-0 flex-1 text-[12.5px] truncate text-zinc-800 dark:text-zinc-200">
                            {item.title}
                          </span>
                          {item.isStarred && (
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />
                          )}
                        </button>
                      ))}
                      {linkedAssets.length > 4 && (
                        <button
                          type="button"
                          onClick={() => openLibrary({ clientId: draft.id, scope: 'library' })}
                          className="pt-2 inline-flex items-center gap-1 text-[12px] text-[#225d4e] dark:text-emerald-300 hover:underline"
                        >
                          查看全部
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-[12px] text-zinc-400">暂无关联灵感资产</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-zinc-700 dark:text-zinc-200">
                      关键决策人
                    </span>
                    <button
                      type="button"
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
                      className="text-[12px] text-[#225d4e] dark:text-emerald-300 hover:underline"
                    >
                      + 添加
                    </button>
                  </div>

                  <div className="divide-y divide-black/[0.07] dark:divide-white/[0.08] border-t border-black/[0.07] dark:border-white/[0.08]">
                    {draft.stakeholders.map((st, idx) => (
                      <div key={st.id} className="py-3.5 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            value={st.name}
                            onChange={(e) => {
                              const list = [...draft.stakeholders]
                              list[idx] = { ...st, name: e.target.value }
                              setDraft({ ...draft, stakeholders: list })
                            }}
                            placeholder="姓名"
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
                          />
                          <input
                            value={st.role}
                            onChange={(e) => {
                              const list = [...draft.stakeholders]
                              list[idx] = { ...st, role: e.target.value }
                              setDraft({ ...draft, stakeholders: list })
                            }}
                            placeholder="职务"
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                stakeholders: draft.stakeholders.filter((s) => s.id !== st.id)
                              })
                            }
                            aria-label="移除决策人"
                            className="p-1.5 rounded-md text-zinc-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          value={st.aestheticPref}
                          onChange={(e) => {
                            const list = [...draft.stakeholders]
                            list[idx] = { ...st, aestheticPref: e.target.value }
                            setDraft({ ...draft, stakeholders: list })
                          }}
                          placeholder="审美与调性偏好"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
                        />
                        <input
                          value={st.coreConcern}
                          onChange={(e) => {
                            const list = [...draft.stakeholders]
                            list[idx] = { ...st, coreConcern: e.target.value }
                            setDraft({ ...draft, stakeholders: list })
                          }}
                          placeholder="考核核心关切"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] text-[12.5px] outline-none focus:border-[#225d4e]"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <Field label="品牌红线与绝对雷区（每行一条）">
                  <textarea
                    rows={4}
                    value={draft.redlines.join('\n')}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        redlines: e.target.value.split('\n').filter((l) => l.trim().length > 0)
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/15 text-[12.5px] outline-none focus:border-amber-600 leading-relaxed"
                  />
                </Field>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>

      {captureClientId && (
        <AddAssetModal
          defaultTab="note"
          presetClientIds={[captureClientId]}
          onClose={() => setCaptureClientId(undefined)}
          onCreated={() => setCaptureClientId(undefined)}
        />
      )}
    </div>
  )
}

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="space-y-1">
    <label className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
      {label}
    </label>
    {children}
  </div>
)
