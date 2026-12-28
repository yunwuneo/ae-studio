import React, { useMemo, useState } from 'react'
import {
  Download,
  FolderPlus,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import type { ClientCooperationStatus, ClientProfile, LibraryItem } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import {
  CLIENT_BTN_PRIMARY,
  CLIENT_DIVIDER,
  COOPERATION_STATUS_META
} from './clientConstants'

interface Props {
  onOpenNewClient: () => void
  onSelectClient: (clientId: string) => void
}

export const ClientsDirectory: React.FC<Props> = ({ onOpenNewClient, onSelectClient }) => {
  const {
    clients,
    projects,
    libraryItems,
    deleteClient,
    openLibrary,
    openAgentWithClient,
    openNewProjectModal,
    exportClientMarkdown
  } = useWorkspaceStore()

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<ClientCooperationStatus | 'all'>('all')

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
    return clients.filter((c) => {
      if (statusFilter !== 'all' && c.cooperationStatus !== statusFilter) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.englishName.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.brandTone.some((t) => t.toLowerCase().includes(q)) ||
        c.pastCases.some((pc) => pc.title.toLowerCase().includes(q))
      )
    })
  }, [clients, query, statusFilter])

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Header (Strictly 1 Primary CTA) */}
      <div
        className={`h-11 shrink-0 px-5 border-b ${CLIENT_DIVIDER} bg-white/85 dark:bg-[#141518] flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[12px] shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                statusFilter === 'all'
                  ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <span>全部</span>
              <span className="text-[11px] tabular-nums opacity-60">{clients.length}</span>
            </button>
            {(['active', 'pitching', 'prospect', 'paused'] as const).map((status) => {
              const count = clients.filter((c) => c.cooperationStatus === status).length
              const active = statusFilter === status
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <span>{COOPERATION_STATUS_META[status].label}</span>
                  <span className="text-[11px] tabular-nums opacity-60">{count}</span>
                </button>
              )
            })}
          </div>

          <div className="relative w-56 max-w-full hidden sm:block">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索品牌、行业、案例…"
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
        </div>

        <button type="button" onClick={onOpenNewClient} className={`${CLIENT_BTN_PRIMARY} h-7 py-0 shrink-0`}>
          <Plus className="w-3.5 h-3.5" />
          新建客户
        </button>
      </div>

      {/* Locally Scrolling Hairline Directory (Restrained 3-Field Rows, Zero Card Clutter) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
        <div className="max-w-[1040px] mx-auto">
          {filteredClients.length === 0 ? (
            <div className="py-24 text-center space-y-3">
              <p className="text-[13px] text-zinc-400">暂无匹配客户档案</p>
              {(query || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    setStatusFilter('all')
                  }}
                  className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  重置筛选
                </button>
              )}
            </div>
          ) : (
            <div className={`border-t ${CLIENT_DIVIDER} divide-y divide-black/[0.06] dark:divide-white/[0.07]`}>
              {filteredClients.map((client: ClientProfile) => {
                const projectCount = projects.filter((p) => p.clientId === client.id).length
                const caseCount = client.pastCases.length
                const refCount =
                  (itemsByClient.get(client.id)?.length || 0) + client.referenceLinks.length
                const statusMeta = COOPERATION_STATUS_META[client.cooperationStatus]

                return (
                  <div
                    key={client.id}
                    onClick={() => onSelectClient(client.id)}
                    className="group py-3.5 px-2.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    {/* Field 1: Status dot + Name + Industry */}
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                        title={statusMeta.label}
                      />
                      <span className="text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                        {client.name}
                      </span>
                      <span className="text-[12px] text-zinc-400 truncate hidden sm:inline">
                        {client.industry}
                      </span>
                      {client.brandAnalysis && (
                        <span
                          title="已生成 AI 全局品牌分析"
                          className="text-[#225d4e] dark:text-emerald-400 opacity-75 shrink-0 hidden md:inline-flex"
                        >
                          <Sparkles className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    {/* Field 2 & 3: Tone/Budget + Structured Counts (tabular-nums) + Overflow */}
                    <div className="flex items-center gap-5 shrink-0 text-[12px]">
                      <span className="text-zinc-500 dark:text-zinc-400 truncate max-w-[200px] hidden lg:inline">
                        {client.typicalBudgetRange || client.brandTone.slice(0, 2).join(' · ')}
                      </span>
                      <span className="text-zinc-400 tabular-nums w-44 text-right">
                        {projectCount} 项目 · {caseCount} 案例 · {refCount} 参考
                      </span>
                      <div className="opacity-70 group-hover:opacity-100 transition-opacity">
                        <OverflowMenu
                          label="客户操作"
                          items={[
                            {
                              id: 'open',
                              label: '打开全页档案',
                              onSelect: () => onSelectClient(client.id)
                            },
                            {
                              id: 'agent',
                              label: '在 Agent 中分析此品牌',
                              icon: <MessageSquare className="w-3.5 h-3.5" />,
                              onSelect: () =>
                                openAgentWithClient(
                                  client.id,
                                  `请结合「${client.name}」的品牌档案与过往案例，帮我分析下次线下活动提案的差异化切入方向。`
                                )
                            },
                            {
                              id: 'new-project',
                              label: '为该客户新建项目',
                              icon: <FolderPlus className="w-3.5 h-3.5" />,
                              onSelect: () => openNewProjectModal({ clientId: client.id })
                            },
                            {
                              id: 'library',
                              label: '查看关联资产库',
                              onSelect: () => openLibrary({ clientId: client.id, scope: 'library' })
                            },
                            {
                              id: 'export',
                              label: '导出客户全案档案 (.md)',
                              icon: <Download className="w-3.5 h-3.5" />,
                              onSelect: () => void exportClientMarkdown(client.id)
                            },
                            {
                              id: 'delete',
                              label: '删除客户档案',
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              danger: true,
                              dividerBefore: true,
                              onSelect: () => {
                                if (window.confirm(`确定删除客户「${client.name}」吗？其历史案例也将一并删除。`)) {
                                  void deleteClient(client.id)
                                }
                              }
                            }
                          ]}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
