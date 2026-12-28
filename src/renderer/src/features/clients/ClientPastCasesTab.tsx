import React, { useMemo, useState } from 'react'
import { Archive, ArrowRight, Plus, Search, X } from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type {
  ClientCaseEventType,
  ClientCaseOwnership,
  ClientPastCase,
  ClientProfile,
  LibraryItem,
  Project
} from '@shared/types'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { CaseTimeline } from './CaseTimeline'
import {
  buildPastCaseFromProject,
  CLIENT_BTN_GHOST,
  CLIENT_BTN_SECONDARY,
  CLIENT_DIVIDER
} from './clientConstants'

interface Props {
  draft: ClientProfile
  clientProjects: Project[]
  clientAssets: LibraryItem[]
  flashedCaseId?: string | null
  onOpenNewCase: (ownership?: ClientCaseOwnership) => void
  onEditCase: (entry: ClientPastCase) => void
  onDeleteCase: (caseId: string) => void
  onArchiveProjectAsCase: (preset: ClientPastCase) => void
  onGoToAnalysis: () => void
}

export const ClientPastCasesTab: React.FC<Props> = ({
  draft,
  clientProjects,
  clientAssets,
  flashedCaseId,
  onOpenNewCase,
  onEditCase,
  onDeleteCase,
  onArchiveProjectAsCase,
  onGoToAnalysis
}) => {
  const { selectProject } = useWorkspaceStore()
  const [ownerFilter, setOwnerFilter] = useState<ClientCaseOwnership | 'all'>('all')
  const [eventFilter, setEventFilter] = useState<ClientCaseEventType | 'all'>('all')
  const [query, setQuery] = useState('')

  const counts = useMemo(
    () => ({
      all: draft.pastCases.length,
      ours: draft.pastCases.filter((c) => c.ownership === 'ours').length,
      external: draft.pastCases.filter((c) => c.ownership === 'external').length,
      inhouse: draft.pastCases.filter((c) => c.ownership === 'inhouse').length
    }),
    [draft.pastCases]
  )

  // Event type and search filter remove rows; ownership filter emphasises lanes without deleting context
  const visibleCases = useMemo(() => {
    const q = query.trim().toLowerCase()
    return draft.pastCases.filter((c) => {
      if (eventFilter !== 'all' && c.eventType !== eventFilter) return false
      if (!q) return true
      return (
        c.title.toLowerCase().includes(q) ||
        c.agencyName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.venue.toLowerCase().includes(q) ||
        c.themeAndConcept.toLowerCase().includes(q) ||
        c.highlights.some((h) => h.toLowerCase().includes(q)) ||
        c.weaknesses.some((w) => w.toLowerCase().includes(q)) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [draft.pastCases, eventFilter, query])

  const archivedProjectIds = useMemo(
    () => new Set(draft.pastCases.map((c) => c.linkedProjectId).filter(Boolean)),
    [draft.pastCases]
  )

  return (
    <div className="max-w-[1120px] mx-auto px-6 py-6 space-y-8">
      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl<ClientCaseOwnership | 'all'>
            ariaLabel="强调案例归属车道"
            value={ownerFilter}
            onChange={setOwnerFilter}
            options={[
              { value: 'all', label: '全部案例', count: counts.all },
              { value: 'ours', label: '我们做的', count: counts.ours },
              { value: 'external', label: '别家做的', count: counts.external },
              { value: 'inhouse', label: '品牌自办', count: counts.inhouse }
            ]}
          />

          <select
            aria-label="筛选活动类型"
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value as ClientCaseEventType | 'all')}
            className="h-7 px-2 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#17181B] text-[12px] text-zinc-600 dark:text-zinc-300 outline-none focus:border-[#225d4e]"
          >
            <option value="all">全部场景</option>
            <option value="popup">快闪 Pop-up</option>
            <option value="roadshow">路演巡展</option>
            <option value="booth">小型展会</option>
            <option value="other">其他线下</option>
          </select>

          <div className="relative w-52 focus-within:w-64 transition-[width] duration-200">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索案例、城市、痛点…"
              className="w-full h-7 pl-7 pr-6 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#17181B] text-[12px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-[#225d4e] dark:focus:border-emerald-500/70 transition-colors"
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
      </div>

      {/* Dual-Track Case Timeline */}
      {visibleCases.length === 0 ? (
        <div className={`py-16 px-6 text-center border-y ${CLIENT_DIVIDER} space-y-3`}>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
            {draft.pastCases.length === 0 ? '暂未收录过往案例' : '没有符合当前筛选条件的过往案例'}
          </p>
          <div className="flex items-center justify-center gap-2">
            {draft.pastCases.length === 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenNewCase('ours')}
                  className={CLIENT_BTN_SECONDARY}
                >
                  <Plus className="w-3.5 h-3.5" />
                  录入我们做的案例
                </button>
                <button
                  type="button"
                  onClick={() => onOpenNewCase('external')}
                  className={CLIENT_BTN_SECONDARY}
                >
                  <Plus className="w-3.5 h-3.5" />
                  录入别家做的案例
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setOwnerFilter('all')
                  setEventFilter('all')
                  setQuery('')
                }}
                className={CLIENT_BTN_SECONDARY}
              >
                清空筛选
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <CaseTimeline
            cases={visibleCases}
            clientAssets={clientAssets}
            ownerFilter={ownerFilter}
            flashedCaseId={flashedCaseId}
            onEditCase={onEditCase}
            onDeleteCase={onDeleteCase}
          />

          {/* Quiet Footer Link to Global Analysis */}
          {draft.pastCases.length > 0 && (
            <div className={`pt-4 border-t ${CLIENT_DIVIDER} text-center`}>
              <button
                type="button"
                onClick={onGoToAnalysis}
                className="ae-press inline-flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300 tabular-nums transition-colors"
              >
                <span>已收录 {draft.pastCases.length} 个案例</span>
                <ArrowRight className="w-3.5 h-3.5" />
                <span className="font-medium">生成全局分析</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Workspace Projects Auto-Link Section */}
      {clientProjects.length > 0 && (
        <section className={`pt-6 border-t ${CLIENT_DIVIDER} space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              可沉淀的项目 ({clientProjects.length})
            </h3>
          </div>

          <div
            className={`border-t ${CLIENT_DIVIDER} divide-y divide-black/[0.06] dark:divide-white/[0.07]`}
          >
            {clientProjects.map((project) => {
              const alreadyArchived = archivedProjectIds.has(project.id)
              return (
                <div
                  key={project.id}
                  className="ae-row group py-3 px-2.5 flex items-center justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.025]"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {project.name}
                    </span>
                    <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums hidden sm:inline">
                      {EVENT_DOMAIN_PRESETS[project.eventType].shortLabel} · {project.city} ·{' '}
                      ¥{(project.budgetMin / 10000).toFixed(0)}–
                      {(project.budgetMax / 10000).toFixed(0)}万
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {alreadyArchived ? (
                      <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400 px-2">
                        已沉淀
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onArchiveProjectAsCase(buildPastCaseFromProject(project))}
                        className={`${CLIENT_BTN_GHOST} ae-reveal h-7 py-0 text-[11.5px] text-[#225d4e] dark:text-emerald-300`}
                      >
                        <Archive className="w-3 h-3" />
                        沉淀为案例
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => selectProject(project.id)}
                      className={`${CLIENT_BTN_GHOST} h-7 py-0 text-[11.5px]`}
                    >
                      进入项目
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
