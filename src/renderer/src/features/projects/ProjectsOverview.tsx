import React, { useState } from 'react'
import { FolderOpen, MessageSquare, Plus, Trash2 } from 'lucide-react'
import { formatBudgetDisplay } from '@shared/briefSync'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { EventType, Project, ProjectStage } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

function getProjectStatus(project: Project): { stage: ProjectStage; label: string; done: boolean } {
  if (!project.brief.decoded || !project.brief.isAligned) {
    return { stage: 'brief', label: '01 Brief 对齐', done: false }
  }
  if (project.strategies.length === 0) {
    return { stage: 'strategy', label: '02 待出策略', done: false }
  }
  if (project.execution.budgetItems.length === 0) {
    return { stage: 'execution', label: '03 待拆报价', done: false }
  }
  const labels: Record<ProjectStage, string> = {
    brief: '01 Brief 对齐',
    strategy: '02 策略工坊',
    execution: '03 报价物料'
  }
  return { stage: project.stage, label: labels[project.stage], done: true }
}

export const ProjectsOverview: React.FC = () => {
  const {
    projects,
    clients,
    selectProject,
    deleteProject,
    openAgentWithProject,
    setNewProjectModalOpen
  } = useWorkspaceStore()
  const [typeFilter, setTypeFilter] = useState<EventType | 'all'>('all')

  const filtered = projects.filter((p) => typeFilter === 'all' || p.eventType === typeFilter)

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Sub-header (1 Primary CTA) */}
      <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3">
        <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[12px]">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
              typeFilter === 'all'
                ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <span>全部</span>
            <span className="text-[11px] tabular-nums opacity-60">{projects.length}</span>
          </button>

          {(['popup', 'roadshow', 'booth'] as const).map((type) => {
            const preset = EVENT_DOMAIN_PRESETS[type]
            const count = projects.filter((p) => p.eventType === type).length
            const active = typeFilter === type
            return (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <span>{preset.shortLabel}</span>
                <span className="text-[11px] tabular-nums opacity-60">{count}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => setNewProjectModalOpen(true)}
          className="h-7 px-3 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          新建项目
        </button>
      </div>

      {/* Locally Scrolling Hairline List (Strictly 3 Core Fields, Zero Cards) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
        <div className="max-w-[960px] mx-auto">
          {filtered.length === 0 ? (
            <div className="py-24 text-center space-y-3">
              <p className="text-[13px] text-zinc-400">当前分类暂无项目</p>
              {typeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setTypeFilter('all')}
                  className="px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  显示全部
                </button>
              )}
            </div>
          ) : (
            <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {filtered.map((project) => {
                const client = clients.find((c) => c.id === project.clientId)
                const preset = EVENT_DOMAIN_PRESETS[project.eventType]
                const status = getProjectStatus(project)

                return (
                  <div
                    key={project.id}
                    onClick={() => selectProject(project.id, status.stage)}
                    className="group py-3.5 px-2 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    {/* Field 1: Title + compact scene/client */}
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          status.done
                            ? 'bg-[#225d4e] dark:bg-emerald-400'
                            : 'bg-zinc-300 dark:bg-zinc-600'
                        }`}
                      />
                      <span className="text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                        {project.name}
                      </span>
                      <span className="text-[12px] text-zinc-400 truncate hidden sm:inline">
                        {preset.shortLabel}
                        {client ? ` · ${client.name}` : ''}
                      </span>
                    </div>

                    {/* Field 2 & 3: Stage Status + Budget/Date (tabular-nums) + Overflow */}
                    <div className="flex items-center gap-5 shrink-0 text-[12px]">
                      <span className="text-zinc-500 dark:text-zinc-400 w-24 text-right hidden md:inline">
                        {status.label}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 tabular-nums w-36 text-right">
                        {formatBudgetDisplay(project.budgetMin, project.budgetMax)}
                        {project.targetDate ? ` · ${project.targetDate.slice(5)}` : ''}
                      </span>
                      <div className="opacity-70 group-hover:opacity-100 transition-opacity">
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
                              onSelect: () => void window.aeStudio.openProjectFolder(project.id)
                            },
                            {
                              id: 'delete',
                              label: '删除项目',
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              danger: true,
                              dividerBefore: true,
                              onSelect: () => {
                                if (window.confirm(`确定删除项目「${project.name}」吗？`)) {
                                  void deleteProject(project.id)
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
