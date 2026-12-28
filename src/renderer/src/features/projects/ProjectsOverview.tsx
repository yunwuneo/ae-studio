import React, { useMemo, useState } from 'react'
import { ArrowRight, FolderOpen, MessageSquare, Plus, Trash2 } from 'lucide-react'
import { formatBudgetDisplay } from '@shared/briefSync'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { EventType, Project } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { TickMeter } from '../../components/ui/TickMeter'
import { shortcut } from '../../components/ui/shortcut'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { getDaysLeft, getProjectProgress } from './projectProgress'

type UrgencyGroupKey = 'this-week' | 'this-month' | 'later' | 'undated' | 'ended'

const URGENCY_META: Array<{ key: UrgencyGroupKey; label: string }> = [
  { key: 'this-week', label: '本周开展' },
  { key: 'this-month', label: '本月' },
  { key: 'later', label: '更晚' },
  { key: 'undated', label: '未定日期' },
  { key: 'ended', label: '已结束' }
]

function getUrgencyKey(days: number | null): UrgencyGroupKey {
  if (days === null) return 'undated'
  if (days < 0) return 'ended'
  if (days <= 7) return 'this-week'
  if (days <= 30) return 'this-month'
  return 'later'
}

export const ProjectsOverview: React.FC = () => {
  const {
    projects,
    clients,
    platform,
    selectProject,
    deleteProject,
    openAgentWithProject,
    setNewProjectModalOpen
  } = useWorkspaceStore()
  const [typeFilter, setTypeFilter] = useState<EventType | 'all'>('all')

  const filterOptions = useMemo(() => {
    return [
      { value: 'all' as const, label: '全部', count: projects.length },
      ...(['popup', 'roadshow', 'booth'] as const).map((type) => ({
        value: type,
        label: EVENT_DOMAIN_PRESETS[type].shortLabel,
        count: projects.filter((p) => p.eventType === type).length
      }))
    ]
  }, [projects])

  const groupedProjects = useMemo(() => {
    const filtered = projects.filter((p) => typeFilter === 'all' || p.eventType === typeFilter)
    const buckets: Record<UrgencyGroupKey, Array<{ project: Project; daysUntil: number | null }>> = {
      'this-week': [],
      'this-month': [],
      later: [],
      undated: [],
      ended: []
    }

    for (const p of filtered) {
      const daysUntil = getDaysLeft(p.targetDate)
      buckets[getUrgencyKey(daysUntil)].push({ project: p, daysUntil })
    }

    // Sort inside each urgency group
    buckets['this-week'].sort((a, b) => (a.daysUntil ?? 0) - (b.daysUntil ?? 0))
    buckets['this-month'].sort((a, b) => (a.daysUntil ?? 0) - (b.daysUntil ?? 0))
    buckets.later.sort((a, b) => (a.daysUntil ?? 0) - (b.daysUntil ?? 0))
    buckets.undated.sort((a, b) => b.project.updatedAt.localeCompare(a.project.updatedAt))
    buckets.ended.sort((a, b) => (b.daysUntil ?? 0) - (a.daysUntil ?? 0))

    return URGENCY_META.filter((m) => buckets[m.key].length > 0).map((m) => ({
      ...m,
      items: buckets[m.key]
    }))
  }, [projects, typeFilter])

  const hasAnyProject = projects.length > 0
  const hasFilteredResults = groupedProjects.length > 0
  let rowIndex = 0

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Sub-header (Single Primary CTA) */}
      <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3">
        <SegmentedControl<EventType | 'all'>
          ariaLabel="按活动场景筛选项目"
          value={typeFilter}
          onChange={setTypeFilter}
          options={filterOptions}
        />

        {hasAnyProject && (
          <button
            type="button"
            onClick={() => setNewProjectModalOpen(true)}
            className="ae-btn-primary h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            新建项目
          </button>
        )}
      </div>

      {/* Locally Scrolling Hairline List (Strictly 3 Core Fields, Zero Cards) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
        <div className="max-w-[960px] mx-auto">
          {!hasAnyProject ? (
            <div className="py-24 text-center space-y-4">
              <div className="space-y-1.5">
                <p className="text-[14px] font-medium text-zinc-800 dark:text-zinc-200">
                  暂无项目
                </p>
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                  按 <kbd className="font-mono px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-[11px]">{shortcut(platform, 'N')}</kbd> 快速新建
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(true)}
                className="ae-btn-primary h-9 px-4 rounded-lg text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                新建项目
              </button>
            </div>
          ) : !hasFilteredResults ? (
            <div className="py-24 text-center space-y-3">
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400">当前筛选暂无项目</p>
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className="ae-press ae-btn-secondary px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1E23] text-[12px] text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                显示全部
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {groupedProjects.map((group) => (
                <section key={group.key} aria-label={group.label}>
                  <h2 className="sticky top-0 z-10 py-1.5 px-2 bg-[#F7F7F5]/95 dark:bg-[#111214]/95 backdrop-blur-sm border-b border-black/[0.07] dark:border-white/[0.08] flex items-center gap-2 text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                    <span>{group.label}</span>
                    <span className="tabular-nums opacity-75">{group.items.length}</span>
                  </h2>

                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                    {group.items.map(({ project, daysUntil }) => {
                      const client = clients.find((c) => c.id === project.clientId)
                      const progress = getProjectProgress(project)
                      const currentIdx = rowIndex++
                      const enterStyle =
                        currentIdx < 12
                          ? ({ '--i': currentIdx } as React.CSSProperties)
                          : undefined

                      const countdownLabel =
                        daysUntil === null
                          ? '—'
                          : daysUntil < 0
                            ? '已结束'
                            : daysUntil === 0
                              ? 'D-0'
                              : `D-${daysUntil}`

                      const countdownClass =
                        daysUntil !== null && daysUntil >= 0 && daysUntil <= 7
                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                          : 'text-zinc-500 dark:text-zinc-400'

                      return (
                        <div
                          key={project.id}
                          role="button"
                          tabIndex={0}
                          style={enterStyle}
                          onClick={() => selectProject(project.id)}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              selectProject(project.id)
                            }
                          }}
                          className={`ae-row group py-3 px-2 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] ${
                            currentIdx < 12 ? 'ae-enter' : ''
                          }`}
                        >
                          {/* Field 1: TickMeter + Project name + muted client suffix */}
                          <div className="min-w-0 flex items-center gap-3 flex-1">
                            <TickMeter
                              steps={progress.tickSteps}
                              activeIndex={progress.activeIndex}
                              size="xs"
                            />
                            <div className="min-w-0 truncate text-[13.5px]">
                              <span className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 transition-colors">
                                {project.name}
                              </span>
                              {client && (
                                <span className="ml-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                                  {client.name}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Field 2: Countdown (D-12) */}
                          <div
                            className={`w-16 text-right font-mono text-[12px] tabular-nums shrink-0 ${countdownClass}`}
                          >
                            {countdownLabel}
                          </div>

                          {/* Field 3: Budget range + hover/focus "进入 →" + OverflowMenu */}
                          <div className="flex items-center justify-end gap-3 shrink-0 w-[224px]">
                            <span className="text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors">
                              {formatBudgetDisplay(project.budgetMin, project.budgetMax)}
                            </span>

                            <span
                              aria-hidden="true"
                              className="ae-reveal inline-flex items-center gap-0.5 text-[11.5px] font-medium text-[#225d4e] dark:text-emerald-300 whitespace-nowrap shrink-0"
                            >
                              进入
                              <ArrowRight className="w-3 h-3" />
                            </span>

                            <div className="opacity-45 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150">
                              <OverflowMenu
                                label="项目操作"
                                items={[
                                  {
                                    id: 'chat',
                                    label: '在 Agent 中对话',
                                    icon: <MessageSquare className="w-3.5 h-3.5" />,
                                    onSelect: () => openAgentWithProject(project.id)
                                  },
                                  {
                                    id: 'folder',
                                    label: '打开本地目录',
                                    icon: <FolderOpen className="w-3.5 h-3.5" />,
                                    onSelect: () =>
                                      void window.aeStudio.openProjectFolder(project.id)
                                  },
                                  {
                                    id: 'delete',
                                    label: '删除项目',
                                    confirmLabel: '再点一次确认删除',
                                    icon: <Trash2 className="w-3.5 h-3.5" />,
                                    danger: true,
                                    dividerBefore: true,
                                    onSelect: () => {
                                      void deleteProject(project.id)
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
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
