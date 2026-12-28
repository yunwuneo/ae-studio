import React, { useMemo, useState } from 'react'
import {
  Download,
  FolderPlus,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X
} from 'lucide-react'
import type { ClientCooperationStatus, ClientProfile, Project } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { TickMeter } from '../../components/ui/TickMeter'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import {
  CLIENT_BTN_PRIMARY,
  CLIENT_BTN_SECONDARY,
  CLIENT_DIVIDER,
  COOPERATION_STATUS_META,
  deriveClientRelationshipLabel
} from './clientConstants'

interface Props {
  onOpenNewClient: () => void
  onSelectClient: (clientId: string) => void
}

export const ClientsDirectory: React.FC<Props> = ({ onOpenNewClient, onSelectClient }) => {
  const {
    clients,
    projects,
    deleteClient,
    openLibrary,
    openAgentWithClient,
    openNewProjectModal,
    exportClientMarkdown
  } = useWorkspaceStore()

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<ClientCooperationStatus | 'all'>('all')

  const projectsByClient = useMemo(() => {
    const map = new Map<string, Project[]>()
    for (const p of projects) {
      if (!p.clientId) continue
      const list = map.get(p.clientId)
      if (list) list.push(p)
      else map.set(p.clientId, [p])
    }
    return map
  }, [projects])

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

  const statusOptions = useMemo(
    () => [
      { value: 'all' as const, label: '全部', count: clients.length },
      ...(['active', 'pitching', 'prospect', 'paused'] as const).map((status) => ({
        value: status,
        label: COOPERATION_STATUS_META[status].label,
        count: clients.filter((c) => c.cooperationStatus === status).length
      }))
    ],
    [clients]
  )

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Header (Strictly 1 Primary CTA) */}
      <div
        className={`h-11 shrink-0 px-5 border-b ${CLIENT_DIVIDER} bg-white/85 dark:bg-[#141518] flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <SegmentedControl<ClientCooperationStatus | 'all'>
            ariaLabel="按合作状态筛选客户"
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusOptions}
          />

          <div className="relative w-56 focus-within:w-72 transition-[width] duration-200 max-w-full hidden sm:block">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索品牌、行业、案例…"
              className="w-full h-7 pl-7 pr-7 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-zinc-50 dark:bg-[#1A1C21] text-[12px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-[#225d4e] dark:focus:border-emerald-500/70 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清空搜索"
                className="ae-press absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenNewClient}
          className={`${CLIENT_BTN_PRIMARY} h-7 py-0 shrink-0`}
        >
          <Plus className="w-3.5 h-3.5" />
          新建客户
        </button>
      </div>

      {/* Locally Scrolling Hairline Directory (Strictly 3-Field Rows) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
        <div className="max-w-[1040px] mx-auto">
          {filteredClients.length === 0 ? (
            <div className="py-24 text-center space-y-3">
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400">暂无匹配客户档案</p>
              {(query || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    setStatusFilter('all')
                  }}
                  className={CLIENT_BTN_SECONDARY}
                >
                  重置筛选
                </button>
              )}
            </div>
          ) : (
            <div
              className={`border-t ${CLIENT_DIVIDER} divide-y divide-black/[0.06] dark:divide-white/[0.07]`}
            >
              {filteredClients.map((client: ClientProfile, idx) => {
                const clientProjects = projectsByClient.get(client.id) || []
                const statusMeta = COOPERATION_STATUS_META[client.cooperationStatus]
                const relationLabel = deriveClientRelationshipLabel(client, clientProjects)
                const hasPositioning = Boolean(
                  client.positioning.trim() || client.brandTier.trim() || client.brandTone.length > 0
                )

                const completenessSteps = [
                  { label: '品牌定位', done: hasPositioning },
                  {
                    label: `决策人 ${client.stakeholders.length}`,
                    done: client.stakeholders.length > 0
                  },
                  {
                    label: `红线 ${client.redlines.length}`,
                    done: client.redlines.length > 0
                  },
                  {
                    label: `过往案例 ${client.pastCases.length}`,
                    done: client.pastCases.length > 0
                  },
                  {
                    label: '全局分析',
                    done: Boolean(client.brandAnalysis)
                  }
                ]

                return (
                  <div
                    key={client.id}
                    role="button"
                    tabIndex={0}
                    style={
                      idx < 12
                        ? ({ '--i': idx } as React.CSSProperties)
                        : undefined
                    }
                    onClick={() => onSelectClient(client.id)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelectClient(client.id)
                      }
                    }}
                    className={`ae-row ${
                      idx < 12 ? 'ae-enter' : ''
                    } group py-3.5 px-3 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03]`}
                  >
                    {/* Field 1: Status dot + Brand Name + muted industry suffix */}
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                        title={statusMeta.label}
                      />
                      <span className="text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                        {client.name}
                        <span className="font-normal text-[12px] text-zinc-500 dark:text-zinc-400 ml-2 hidden sm:inline">
                          {client.industry}
                        </span>
                      </span>
                    </div>

                    {/* Field 2: Relationship Temperature & Field 3: 5-Tick Completeness + Overflow */}
                    <div className="flex items-center gap-6 shrink-0 text-[12px]">
                      <span className="text-zinc-500 dark:text-zinc-400 tabular-nums hidden md:inline">
                        {relationLabel}
                      </span>

                      <div className="flex items-center gap-3">
                        <TickMeter steps={completenessSteps} size="xs" />
                        <div className="opacity-65 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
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
                                onSelect: () =>
                                  openLibrary({ clientId: client.id, scope: 'library' })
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
                                confirmLabel: '再点一次确认删除',
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                danger: true,
                                dividerBefore: true,
                                onSelect: () => {
                                  void deleteClient(client.id)
                                }
                              }
                            ]}
                          />
                        </div>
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
