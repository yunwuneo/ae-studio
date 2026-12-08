import React from 'react'
import {
  ArrowRight,
  Calendar,
  FolderOpen,
  MapPin,
  Plus,
  Trash2,
  Wallet
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

export const ProjectsOverview: React.FC = () => {
  const { projects, clients, selectProject, deleteProject, setNewProjectModalOpen } =
    useWorkspaceStore()

  return (
    <div className="h-full overflow-y-auto px-8 py-7 max-w-6xl mx-auto">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            活动项目工作台
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            聚焦快闪 Pop-up、路演巡展与小型展会，贯通「客策一体」全链路工作流
          </p>
        </div>
        <button
          onClick={() => setNewProjectModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12.5px] font-medium shadow-xs transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          新建活动项目
        </button>
      </div>

      {/* Three Domain Quick Info Strip */}
      <div className="grid grid-cols-3 gap-3 mb-7">
        {(['popup', 'roadshow', 'booth'] as const).map((type) => {
          const preset = EVENT_DOMAIN_PRESETS[type]
          const count = projects.filter((p) => p.eventType === type).length
          return (
            <div
              key={type}
              className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#1C1D22] px-4 py-3"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-100">
                  {preset.label}
                </span>
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-black/[0.045] dark:bg-white/[0.07] text-zinc-500">
                  {count} 个项目
                </span>
              </div>
              <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {preset.tagline}
              </p>
            </div>
          )
        })}
      </div>

      {/* Project Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.map((project) => {
          const client = clients.find((c) => c.id === project.clientId)
          const preset = EVENT_DOMAIN_PRESETS[project.eventType]
          const steps = [
            { label: '01 Brief 对齐', done: project.brief.isAligned },
            { label: '02 策略创意', done: project.strategies.length > 0 },
            { label: '03 报价物料', done: project.execution.budgetItems.length > 0 }
          ]

          return (
            <div
              key={project.id}
              onClick={() => selectProject(project.id)}
              className="group cursor-pointer rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#1C1D22] p-5 hover:border-[#225d4e]/50 dark:hover:border-emerald-500/50 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#225d4e]/10 text-[#225d4e] dark:text-emerald-300">
                      {preset.shortLabel}
                    </span>
                    {client && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] bg-black/[0.045] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300">
                        {client.name}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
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

                <h3 className="text-[16px] font-semibold text-zinc-900 dark:text-zinc-100 leading-snug mb-3">
                  {project.name}
                </h3>

                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-zinc-500 dark:text-zinc-400 mb-4">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 opacity-65" />
                    {project.city} · {project.venueAreaSqm}㎡
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Wallet className="w-3.5 h-3.5 opacity-65" />¥
                    {(project.budgetMin / 10000).toFixed(0)}-{(project.budgetMax / 10000).toFixed(0)}万
                  </span>
                  {project.targetDate && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 opacity-65" />
                      {project.targetDate}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {steps.map((st) => (
                    <span
                      key={st.label}
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                        st.done
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'bg-black/[0.04] dark:bg-white/[0.06] text-zinc-400'
                      }`}
                    >
                      {st.label}
                    </span>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#225d4e] dark:text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                  进入工作区
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
