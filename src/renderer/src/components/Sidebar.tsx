import React from 'react'
import {
  Bookmark,
  Briefcase,
  Building2,
  Check,
  ClipboardList,
  Layers,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Sparkles
} from 'lucide-react'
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
      label: '报价物料',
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
    agentThreads,
    activeThreadId,
    setNavSection,
    selectProject,
    setActiveStage,
    selectAgentThread,
    setAgentHistoryDrawerOpen,
    setCommandPaletteOpen,
    setNewProjectModalOpen
  } = useWorkspaceStore()

  const localReadyCount = detections.filter(
    (d) => d.category === 'local-agent' && d.available
  ).length
  const savedThreads = agentThreads.filter((t) => t.messages.length > 0)

  return (
    <aside className="w-[220px] shrink-0 h-full flex flex-col border-r border-black/[0.07] dark:border-white/[0.08] bg-[#F2F2EF]/85 dark:bg-[#141518]/92 backdrop-blur-2xl">
      {/* macOS Traffic Lights Clearance & App Title */}
      <div
        className={`h-11 shrink-0 flex items-center justify-between pr-2.5 app-drag ${
          platform === 'darwin' ? 'pl-[76px]' : 'pl-3.5'
        }`}
      >
        <span className="text-[13px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
          AE Studio
        </span>
        <button
          type="button"
          onClick={() => setNewProjectModalOpen(true)}
          title="新建项目 (⌘N)"
          aria-label="新建项目"
          className="app-no-drag w-6 h-6 rounded-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick Command Trigger */}
      <div className="px-2.5 pb-2.5 shrink-0">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="w-full h-7 flex items-center justify-between px-2 rounded-md border border-black/[0.07] dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06] text-zinc-500 dark:text-zinc-400 text-[12px] transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 opacity-65" />
            <span>搜索</span>
          </span>
          <kbd className="text-[10px] font-mono text-zinc-400">⌘K</kbd>
        </button>
      </div>

      {/* Local Scrollable Navigation */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 space-y-5 pb-3">
        {/* Primary Destinations */}
        <div className="space-y-0.5">
          <div className="space-y-0.5">
            <NavButton
              active={navSection === 'agent'}
              icon={<MessageSquare className="w-3.5 h-3.5" />}
              label="Agent"
              shortcutHint="⌘0"
              onClick={() => setNavSection('agent')}
            />
            {savedThreads.length > 0 && (
              <div className="ml-[11px] pl-2.5 border-l border-black/[0.08] dark:border-white/[0.09] space-y-0.5 py-0.5">
                {savedThreads.slice(0, 4).map((thread) => {
                  const isActiveThread = navSection === 'agent' && activeThreadId === thread.id
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => selectAgentThread(thread.id)}
                      className={`w-full text-left px-2 py-1 rounded-md text-[11.5px] truncate transition-colors ${
                        isActiveThread
                          ? 'bg-black/[0.07] dark:bg-white/[0.1] text-[#225d4e] dark:text-emerald-300 font-medium'
                          : 'text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      {thread.title}
                    </button>
                  )
                })}
                {savedThreads.length > 4 && (
                  <button
                    type="button"
                    onClick={() => {
                      setNavSection('agent')
                      setAgentHistoryDrawerOpen(true)
                    }}
                    className="w-full text-left px-2 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 tabular-nums"
                  >
                    全部历史 ({savedThreads.length})
                  </button>
                )}
              </div>
            )}
          </div>
          <NavButton
            active={navSection === 'projects'}
            icon={<Briefcase className="w-3.5 h-3.5" />}
            label="项目"
            badge={String(projects.length)}
            onClick={() => setNavSection('projects')}
          />
          <NavButton
            active={navSection === 'clients'}
            icon={<Building2 className="w-3.5 h-3.5" />}
            label="客户"
            badge={String(clients.length)}
            onClick={() => setNavSection('clients')}
          />
          <NavButton
            active={navSection === 'library'}
            icon={<Bookmark className="w-3.5 h-3.5" />}
            label="资产库"
            badge={String(libraryItems.length)}
            onClick={() => setNavSection('library')}
          />
        </div>

        {/* Projects List (Hairline indent rail, zero nested cards) */}
        <div className="space-y-1">
          <div className="px-2 pb-0.5 text-[10.5px] font-medium text-zinc-400 dark:text-zinc-500">
            活动项目
          </div>

          <div className="space-y-0.5">
            {projects.map((project) => {
              const isActiveProject = project.id === activeProjectId
              const inWorkspace = isActiveProject && navSection === 'project-workspace'
              const stages = getProjectStages(project)

              return (
                <div key={project.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => selectProject(project.id)}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left transition-colors ${
                      inWorkspace
                        ? 'text-zinc-900 dark:text-zinc-100 font-medium bg-black/[0.045] dark:bg-white/[0.06]'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        inWorkspace
                          ? 'bg-[#225d4e] dark:bg-emerald-400'
                          : 'bg-zinc-300 dark:bg-zinc-600'
                      }`}
                    />
                    <span className="text-[12.5px] truncate">{project.name}</span>
                  </button>

                  {inWorkspace && (
                    <div className="ml-[11px] pl-2.5 border-l border-black/[0.08] dark:border-white/[0.09] space-y-0.5 py-0.5">
                      {stages.map((st) => {
                        const isSelected = activeStage === st.key
                        return (
                          <button
                            key={st.key}
                            type="button"
                            onClick={() => {
                              setNavSection('project-workspace')
                              setActiveStage(st.key)
                            }}
                            className={`w-full flex items-center justify-between px-2 py-1 rounded-md text-[12px] transition-colors ${
                              isSelected
                                ? 'bg-black/[0.07] dark:bg-white/[0.1] text-[#225d4e] dark:text-emerald-300 font-medium'
                                : 'text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-800 dark:hover:text-zinc-200'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] font-mono tabular-nums opacity-60">
                                {st.index}
                              </span>
                              <span className="opacity-75">{st.icon}</span>
                              <span className="truncate">{st.label}</span>
                            </span>
                            {st.done && (
                              <Check className="w-3 h-3 shrink-0 text-[#225d4e] dark:text-emerald-400" />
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

      {/* Bottom Pinned Settings */}
      <div className="p-2 shrink-0 border-t border-black/[0.06] dark:border-white/[0.07]">
        <button
          type="button"
          onClick={() => setNavSection('settings')}
          className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[12px] transition-colors ${
            navSection === 'settings'
              ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-900 dark:text-zinc-100 font-medium'
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <Settings className="w-3.5 h-3.5 opacity-75" />
            <span>设置</span>
          </span>
          <span className="flex items-center gap-1.5 text-[10.5px] tabular-nums text-zinc-400">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                localReadyCount > 0 ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
            <span>{localReadyCount > 0 ? `${localReadyCount} 就绪` : '离线'}</span>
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
  shortcutHint?: string
  onClick: () => void
}

const NavButton: React.FC<NavButtonProps> = ({
  active,
  icon,
  label,
  badge,
  shortcutHint,
  onClick
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[12.5px] transition-colors ${
      active
        ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-900 dark:text-zinc-100 font-medium'
        : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
    }`}
  >
    <span className="flex items-center gap-2">
      <span className={active ? 'text-[#225d4e] dark:text-emerald-400' : 'opacity-70'}>{icon}</span>
      <span>{label}</span>
    </span>
    {badge ? (
      <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">{badge}</span>
    ) : shortcutHint ? (
      <span className="text-[10px] font-mono text-zinc-400">{shortcutHint}</span>
    ) : null}
  </button>
)
