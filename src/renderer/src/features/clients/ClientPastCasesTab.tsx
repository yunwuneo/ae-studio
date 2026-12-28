import React, { useMemo, useState } from 'react'
import {
  Archive,
  ArrowRight,
  Calendar,
  ExternalLink,
  MapPin,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type {
  ClientCaseEventType,
  ClientCaseOwnership,
  ClientPastCase,
  ClientProfile,
  LibraryItem,
  Project
} from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import {
  buildPastCaseFromProject,
  CASE_EVENT_TYPE_LABELS,
  CASE_OWNERSHIP_META,
  CLIENT_BTN_GHOST,
  CLIENT_BTN_SECONDARY,
  CLIENT_DIVIDER
} from './clientConstants'

interface Props {
  draft: ClientProfile
  clientProjects: Project[]
  clientAssets: LibraryItem[]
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

  const filteredCases = useMemo(() => {
    const q = query.trim().toLowerCase()
    return draft.pastCases
      .filter((c) => {
        if (ownerFilter !== 'all' && c.ownership !== ownerFilter) return false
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
      .sort((a, b) => (b.date || b.updatedAt).localeCompare(a.date || a.updatedAt))
  }, [draft.pastCases, ownerFilter, eventFilter, query])

  const archivedProjectIds = useMemo(
    () => new Set(draft.pastCases.map((c) => c.linkedProjectId).filter(Boolean)),
    [draft.pastCases]
  )

  return (
    <div className="max-w-[1120px] mx-auto px-6 py-6 space-y-8">
      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Ownership Segmented Control */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[12px]">
            {(
              [
                ['all', '全部案例'],
                ['ours', '我们做的'],
                ['external', '别家做的'],
                ['inhouse', '品牌自办']
              ] as const
            ).map(([key, label]) => {
              const active = ownerFilter === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setOwnerFilter(key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <span>{label}</span>
                  <span className="text-[11px] tabular-nums opacity-60">{counts[key]}</span>
                </button>
              )
            })}
          </div>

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

          <div className="relative w-52">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索案例、代理商、痛点…"
              className="w-full h-7 pl-7 pr-6 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#17181B] text-[12px] outline-none focus:border-[#225d4e]"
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

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenNewCase('external')}
            className={CLIENT_BTN_SECONDARY}
          >
            <Plus className="w-3.5 h-3.5" />
            记一条别家案例
          </button>
          {draft.pastCases.length > 0 && (
            <button
              type="button"
              onClick={onGoToAnalysis}
              className={`${CLIENT_BTN_GHOST} text-[#225d4e] dark:text-emerald-300`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              去全局分析
            </button>
          )}
        </div>
      </div>

      {/* Cases Editorial Grid */}
      {filteredCases.length === 0 ? (
        <div
          className={`py-16 px-6 text-center border-y ${CLIENT_DIVIDER} space-y-3`}
        >
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
            {draft.pastCases.length === 0
              ? '暂未收录该品牌的过往线下案例。同时记录「我们做的」和「别家做的」，有助于全局看清品牌审美演进、避开雷同并找到破局点。'
              : '没有符合当前筛选条件的过往案例'}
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCases.map((entry) => {
            const ownerMeta = CASE_OWNERSHIP_META[entry.ownership]
            const linkedAssetCount = entry.linkedLibraryItemIds.filter((id) =>
              clientAssets.some((a) => a.id === id)
            ).length

            return (
              <article
                key={entry.id}
                onClick={() => onEditCase(entry)}
                className={`group cursor-pointer rounded-xl border ${CLIENT_DIVIDER} bg-white dark:bg-[#17181B] hover:border-[#225d4e]/45 dark:hover:border-emerald-400/40 overflow-hidden transition-colors flex flex-col`}
              >
                {/* Optional Cover Image Strip (only when real image exists) */}
                {entry.localAssetUrl && (
                  <div className={`h-40 w-full overflow-hidden border-b ${CLIENT_DIVIDER} bg-zinc-100 dark:bg-[#141518]`}>
                    <img
                      src={entry.localAssetUrl}
                      alt={entry.title}
                      className="w-full h-full object-cover group-hover:scale-[1.015] transition-transform duration-300"
                    />
                  </div>
                )}

                <div className="p-4 flex-1 flex flex-col gap-3">
                  {/* Top Badge Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${ownerMeta.badgeClass}`}
                      >
                        {ownerMeta.label}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {CASE_EVENT_TYPE_LABELS[entry.eventType]}
                      </span>
                      {entry.agencyName && (
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[160px]">
                          · {entry.agencyName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {entry.rating && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] tabular-nums text-zinc-500 mr-1">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                          {entry.rating}
                        </span>
                      )}
                      {entry.sourceUrl && /^https?:\/\//i.test(entry.sourceUrl) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void window.aeStudio.openExternal(entry.sourceUrl)
                          }}
                          title="打开案例原文链接"
                          className="p-1 rounded text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (window.confirm(`确定删除案例「${entry.title}」吗？`)) {
                            onDeleteCase(entry.id)
                          }
                        }}
                        title="删除案例"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-rose-500 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title & Compact Metadata */}
                  <div className="space-y-1">
                    <h4 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 transition-colors leading-snug">
                      {entry.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {entry.date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 opacity-60" />
                          {entry.date}
                        </span>
                      )}
                      {(entry.city || entry.venue) && (
                        <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                          <MapPin className="w-3 h-3 opacity-60 shrink-0" />
                          <span className="truncate">
                            {[entry.city, entry.venue].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                      )}
                      {entry.areaSqm ? <span>{entry.areaSqm}㎡</span> : null}
                      {entry.budgetRange && <span>预算 {entry.budgetRange}</span>}
                    </div>
                  </div>

                  {/* Theme Concept */}
                  {entry.themeAndConcept && (
                    <p className="text-[12.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-2">
                      {entry.themeAndConcept}
                    </p>
                  )}

                  {/* Highlights & Weaknesses Dual Digest */}
                  {(entry.highlights.length > 0 || entry.weaknesses.length > 0) && (
                    <div className={`pt-2.5 border-t ${CLIENT_DIVIDER} grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]`}>
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-[#225d4e] dark:text-emerald-400">
                          亮点 / 可延续
                        </div>
                        {entry.highlights.length > 0 ? (
                          <ul className="space-y-1 text-zinc-600 dark:text-zinc-300">
                            {entry.highlights.slice(0, 2).map((h, i) => (
                              <li key={i} className="flex items-start gap-1.5 leading-snug">
                                <span className="w-1 h-1 rounded-full bg-[#225d4e] dark:bg-emerald-400 mt-1.5 shrink-0" />
                                <span className="line-clamp-2">{h}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-zinc-400 text-[11.5px]">待补充</span>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          踩坑 / 避雷点
                        </div>
                        {entry.weaknesses.length > 0 ? (
                          <ul className="space-y-1 text-zinc-600 dark:text-zinc-300">
                            {entry.weaknesses.slice(0, 2).map((w, i) => (
                              <li key={i} className="flex items-start gap-1.5 leading-snug">
                                <span className="w-1 h-1 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                                <span className="line-clamp-2">{w}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-zinc-400 text-[11.5px]">无明显痛点</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Takeaway / Footer Strip */}
                  {(entry.takeawaysForUs || linkedAssetCount > 0 || entry.tags.length > 0) && (
                    <div className={`mt-auto pt-2.5 border-t ${CLIENT_DIVIDER} space-y-2`}>
                      {entry.takeawaysForUs && (
                        <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">启示：</span>
                          {entry.takeawaysForUs}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                        <div className="flex flex-wrap items-center gap-1 min-w-0">
                          {entry.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.06] text-zinc-500 dark:text-zinc-400"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        {linkedAssetCount > 0 && (
                          <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                            <Paperclip className="w-3 h-3" />
                            {linkedAssetCount} 附件
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Workspace Projects Auto-Link Section */}
      {clientProjects.length > 0 && (
        <section className={`pt-6 border-t ${CLIENT_DIVIDER} space-y-3`}>
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              工作空间内的该项目记录 ({clientProjects.length})
            </h3>
            <span className="text-[11.5px] text-zinc-400">
              可一键将进行中或已交付项目沉淀为「我们做的」过往案例复盘
            </span>
          </div>

          <div className={`border-t ${CLIENT_DIVIDER} divide-y divide-black/[0.06] dark:divide-white/[0.07]`}>
            {clientProjects.map((project) => {
              const alreadyArchived = archivedProjectIds.has(project.id)
              return (
                <div
                  key={project.id}
                  className="py-3 px-1 flex items-center justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.025] transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {project.name}
                    </span>
                    <span className="text-[11.5px] text-zinc-400 shrink-0 tabular-nums">
                      {EVENT_DOMAIN_PRESETS[project.eventType].shortLabel} · {project.city} ·{' '}
                      {project.venueAreaSqm}㎡ · ¥{(project.budgetMin / 10000).toFixed(0)}–
                      {(project.budgetMax / 10000).toFixed(0)}万
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {alreadyArchived ? (
                      <span className="text-[11.5px] text-zinc-400">已沉淀到案例库</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onArchiveProjectAsCase(buildPastCaseFromProject(project))}
                        className={`${CLIENT_BTN_SECONDARY} h-7 py-0 text-[11.5px]`}
                      >
                        <Archive className="w-3 h-3" />
                        沉淀为过往案例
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
