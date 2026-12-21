import React from 'react'
import {
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Layers,
  Plus,
  Search,
  Settings,
  Sparkles
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { Project, ProjectStage } from '@shared/types'
import { useWorkspaceStore } from '../store/useWorkspaceStore'

function getProjectStages(project: Project): Array<{
  key: ProjectStage
  index: string
  label: string
  done: boolean
  icon: React.ReactNode
}> {
  return [
    {
      key: 'brief',
      index: '01',
      label: 'Brief 对齐',
      done: project.brief.isAligned,
      icon: <ClipboardList className="w-3.5 h-3.5" />
    },
    {
      key: 'strategy',
      index: '02',
      label: '策略工坊',
      done: project.strategies.length > 0,
      icon: <Sparkles className="w-3.5 h-3.5" />
    },
    {
      key: 'execution',
      index: '03',
      label: '报价与物料',
      done: project.execution.budgetItems.length > 0,
      icon: <Layers className="w-3.5 h-3.5" />
    }
  ]
}

export const Sidebar: React.FC = () => {
  const {
    platform,
    projects,
    clients,
    libraryItems,
    detections,
    navSection,
    activeProjectId,
    activeStage,
    setNavSection,
    selectProject,
    setActiveStage,
    setCommandPaletteOpen,
    setNewProjectModalOpen
  } = useWorkspaceStore()

  const antigravity = detections.find((d) => d.kind === 'local-antigravity')
  const codex = detections.find((d) => d.kind === 'local-codex')
  const localReadyCount = [antigravity, codex].filter((d) => d?.available).length

  return (
    <aside className="w-[228px] shrink-0 h-full flex flex-col border-r border-black/[0.07] dark:border-white/[0.08] bg-[#F3F3F0]/85 dark:bg-[#17181C]/90 backdrop-blur-2xl">
      {/* macOS Traffic Lights Clearance & Draggable Header */}
      <div
        className={`h-11 shrink-0 flex items-center justify-between px-3 app-drag ${
          platform === 'darwin' ? 'pl-[76px]' : 'pl-3.5'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 rounded-md bg-[#225d4e] text-white flex items-center justify-center text-[10px] font-bold tracking-tight shadow-xs">
            AE
          </div>
          <span className="text-[13px] font-semibold tracking-tight text-zinc-800 dark:text-zinc-100 truncate">
            AE Studio
          </span>
        </div>
        <button
          onClick={() => setNewProjectModalOpen(true)}
          title="新建活动项目 (⌘N)"
          className="app-no-drag w-6 h-6 rounded-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick Search Trigger */}
      <div className="px-3 pb-3">
        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-zinc-500 dark:text-zinc-400 text-[12px] transition-colors"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 opacity-70" />
            <span>搜索或指令…</span>
          </span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-white/10 text-zinc-500 dark:text-zinc-300 border border-black/[0.05] dark:border-white/[0.08]">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Scrollable Navigation (2 clean sections, zero duplication) */}
      <div className="flex-1 overflow-y-auto px-2.5 space-y-5 pb-4">
        {/* Section 1: Global Workspace */}
        <div className="space-y-0.5">
          <div className="px-2 pb-1 text-[10.5px] font-medium text-zinc-400 dark:text-zinc-500">
            工作空间
          </div>
          <NavButton
            active={navSection === 'projects'}
            icon={<Briefcase className="w-3.5 h-3.5" />}
            label="全部项目"
            badge={String(projects.length)}
            onClick={() => setNavSection('projects')}
          />
          <NavButton
            active={navSection === 'clients'}
            icon={<Building2 className="w-3.5 h-3.5" />}
            label="客户大脑"
            badge={String(clients.length)}
            onClick={() => setNavSection('clients')}
          />
          <NavButton
            active={navSection === 'library'}
            icon={<Bookmark className="w-3.5 h-3.5" />}
            label="灵感与案例库"
            badge={String(libraryItems.length)}
            onClick={() => setNavSection('library')}
          />
        </div>

        {/* Section 2: Projects with inline 3-step workflow for active project */}
        <div className="space-y-1">
          <div className="px-2 pb-0.5 flex items-center justify-between">
            <span className="text-[10.5px] font-medium text-zinc-400 dark:text-zinc-500">
              活动项目
            </span>
            <button
              onClick={() => setNewProjectModalOpen(true)}
              className="text-[11px] text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
              title="新建活动项目"
            >
              + 新建
            </button>
          </div>

          <div className="space-y-1.5">
            {projects.map((project) => {
              const isActiveProject = project.id === activeProjectId
              const inWorkspace = isActiveProject && navSection === 'project-workspace'
              const client = clients.find((c) => c.id === project.clientId)
              const stages = getProjectStages(project)

              return (
                <div
                  key={project.id}
                  className={`rounded-xl transition-colors ${
                    isActiveProject
                      ? 'bg-white/80 dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.07] p-1.5'
                      : ''
                  }`}
                >
                  <button
                    onClick={() => selectProject(project.id)}
                    className={`w-full text-left px-2 py-1.5 rounded-lg transition-colors ${
                      isActiveProject
                        ? 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                        : 'hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isActiveProject
                            ? 'bg-[#225d4e] dark:bg-emerald-400'
                            : 'bg-zinc-300 dark:bg-zinc-600'
                        }`}
                      />
                      <span
                        className={`text-[12.5px] truncate ${
                          isActiveProject
                            ? 'font-semibold text-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {project.name}
                      </span>
                    </div>
                    {isActiveProject && (
                      <div className="pl-3 mt-0.5 text-[10.5px] text-zinc-400 truncate">
                        {EVENT_DOMAIN_PRESETS[project.eventType].shortLabel}
                        {client ? ` · ${client.name}` : ''}
                      </div>
                    )}
                  </button>

                  {isActiveProject && (
                    <div className="mt-1 pt-1 border-t border-black/[0.05] dark:border-white/[0.06] space-y-0.5">
                      {stages.map((st) => {
                        const isSelected = inWorkspace && activeStage === st.key
                        return (
                          <button
                            key={st.key}
                            onClick={() => {
                              setNavSection('project-workspace')
                              setActiveStage(st.key)
                            }}
                            className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[12px] transition-all ${
                              isSelected
                                ? 'bg-[#225d4e] text-white font-medium shadow-xs'
                                : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={`text-[10px] font-mono ${
                                  isSelected ? 'text-emerald-200' : 'text-zinc-400'
                                }`}
                              >
                                {st.index}
                              </span>
                              {st.icon}
                              <span className="truncate">{st.label}</span>
                            </span>
                            {st.done && (
                              <CheckCircle2
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSelected
                                    ? 'text-emerald-200'
                                    : 'text-emerald-600/80 dark:text-emerald-400/80'
                                }`}
                              />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Bottom Settings & Local Agent Status */}
      <div className="p-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
        <button
          onClick={() => setNavSection('settings')}
          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[12px] transition-colors ${
            navSection === 'settings'
              ? 'bg-black/[0.08] dark:bg-white/[0.1] text-zinc-900 dark:text-white font-medium'
              : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
          }`}
        >
          <span className="flex items-center gap-2">
            <Settings className="w-3.5 h-3.5" />
            <span>AI 与设置</span>
          </span>
          <span className="flex items-center gap-1.5 text-[10.5px]">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                localReadyCount > 0 ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
            <span className="text-zinc-400">
              {localReadyCount > 0 ? `${localReadyCount} 就绪` : '离线模式'}
            </span>
          </span>
        </button>
      </div>
    </aside>
  )
}

interface NavButtonProps {
  active: boolean
  icon: React.ReactNode
  label: string
  badge?: string
  onClick: () => void
}

const NavButton: React.FC<NavButtonProps> = ({ active, icon, label, badge, onClick }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] transition-colors ${
      active
        ? 'bg-black/[0.075] dark:bg-white/[0.11] text-zinc-900 dark:text-white font-medium'
        : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
    }`}
  >
    <span className="flex items-center gap-2">
      <span className="opacity-75">{icon}</span>
      <span>{label}</span>
    </span>
    {badge && (
      <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">{badge}</span>
    )}
  </button>
)
