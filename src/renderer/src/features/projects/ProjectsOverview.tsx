import React, { useState } from 'react'
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  FolderOpen,
  MapPin,
  Plus,
  Trash2,
  Wallet
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { EventType, Project, ProjectStage } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

function getNextStepMeta(project: Project): { stage: ProjectStage; cta: string } {
  if (!project.brief.decoded || !project.brief.isAligned) {
    return { stage: 'brief', cta: '继续 Brief 对齐' }
  }
  if (project.strategies.length === 0) {
    return { stage: 'strategy', cta: '生成策略创意' }
  }
  if (project.execution.budgetItems.length === 0) {
    return { stage: 'execution', cta: '拆解报价与物料' }
  }
  const labels: Record<ProjectStage, string> = {
    brief: '查看 Brief 对齐',
    strategy: '进入策略工坊',
    execution: '查看报价与物料'
  }
  return { stage: project.stage, cta: labels[project.stage] }
}

export const ProjectsOverview: React.FC = () => {
  const { projects, clients, selectProject, deleteProject, setNewProjectModalOpen } =
    useWorkspaceStore()
  const [typeFilter, setTypeFilter] = useState<EventType | 'all'>('all')

  const filtered = projects.filter((p) => typeFilter === 'all' || p.eventType === typeFilter)

  return (
    <div className="h-full overflow-y-auto px-8 py-7">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Clean Header + Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              活动项目工作台
            </h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400 mt-1">
              选择一个项目继续推进，或新建线下活动进入三步客策闭环
            </p>
          </div>
          <button
            onClick={() => setNewProjectModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[13px] font-medium shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            新建活动项目
          </button>
        </div>

        {/* Clickable Scene Filter Strip (replaces static 3-box text strip) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] transition-colors ${
              typeFilter === 'all'
                ? 'bg-[#225d4e] text-white font-medium'
                : 'bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.09] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50'
            }`}
          >
            全部项目
            <span className="text-[11px] font-mono opacity-75">{projects.length}</span>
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] transition-colors ${
                  active
                    ? 'bg-[#225d4e] text-white font-medium'
                    : 'bg-white dark:bg-[#1C1D22] border border-black/[0.08] dark:border-white/[0.09] text-zinc-600 dark:text-zinc-300 hover:border-[#225d4e]/50'
                }`}
              >
                <span>{preset.shortLabel}</span>
                <span className="text-[11px] font-mono opacity-75">{count}</span>
              </button>
            )
          })}
        </div>

        {/* Project Cards */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-black/[0.12] dark:border-white/[0.12] bg-white/60 dark:bg-[#1C1D22]/60 py-16 px-6 text-center space-y-3">
            <p className="text-[14px] font-medium text-zinc-700 dark:text-zinc-200">
              当前分类暂无活动项目
            </p>
            <div className="flex items-center justify-center gap-2">
              {typeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setTypeFilter('all')}
                  className="px-3.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12.5px] text-zinc-600 dark:text-zinc-300"
                >
                  查看全部项目
                </button>
              )}
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#225d4e] text-white text-[12.5px] font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                新建项目
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((project) => {
              const client = clients.find((c) => c.id === project.clientId)
              const preset = EVENT_DOMAIN_PRESETS[project.eventType]
              const nextStep = getNextStepMeta(project)
              const steps: Array<{ key: ProjectStage; label: string; done: boolean }> = [
                { key: 'brief', label: '01 Brief 对齐', done: project.brief.isAligned },
                { key: 'strategy', label: '02 策略创意', done: project.strategies.length > 0 },
                {
                  key: 'execution',
                  label: '03 报价物料',
                  done: project.execution.budgetItems.length > 0
                }
              ]

              return (
                <div
                  key={project.id}
                  onClick={() => selectProject(project.id, nextStep.stage)}
                  className="group cursor-pointer rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#1C1D22] p-5 hover:border-[#225d4e]/55 dark:hover:border-emerald-500/50 hover:shadow-md transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 shrink-0">
                          {preset.shortLabel}
                        </span>
                        {client && (
                          <span className="text-[12px] text-zinc-500 dark:text-zinc-400 truncate">
                            {client.name}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void window.aeStudio.openProjectFolder(project.id)
                          }}
                          title="打开本地项目文件夹"
                          className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (window.confirm(`确定删除项目「${project.name}」吗？`)) {
                              void deleteProject(project.id)
                            }
                          }}
                          title="删除项目"
                          className="p-1.5 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="text-[16px] font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                      {project.name}
                    </h3>

                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 opacity-60" />
                        {project.city} · {project.venueAreaSqm}㎡
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Wallet className="w-3.5 h-3.5 opacity-60" />¥
                        {(project.budgetMin / 10000).toFixed(0)}-
                        {(project.budgetMax / 10000).toFixed(0)}万
                      </span>
                      {project.targetDate && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 opacity-60" />
                          {project.targetDate}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Direct-jump Stage Pills + Clear Next Action CTA */}
                  <div className="pt-3.5 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {steps.map((st) => (
                        <button
                          key={st.key}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            selectProject(project.id, st.key)
                          }}
                          title={`直接进入 ${st.label}`}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                            st.done
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                              : 'bg-black/[0.045] dark:bg-white/[0.06] text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.08] dark:hover:bg-white/[0.12]'
                          }`}
                        >
                          {st.done && <CheckCircle2 className="w-3 h-3" />}
                          {st.label}
                        </button>
                      ))}
                    </div>

                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#225d4e]/[0.08] dark:bg-emerald-500/15 text-[12px] font-medium text-[#225d4e] dark:text-emerald-300 group-hover:bg-[#225d4e] group-hover:text-white transition-colors">
                      {nextStep.cta}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
