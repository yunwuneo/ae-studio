import React from 'react'
import {
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Compass,
  FolderOpen,
  Layers,
  Plus,
  Search,
  Settings,
  Sparkles
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type { ProjectStage } from '@shared/types'
import { useWorkspaceStore } from '../store/useWorkspaceStore'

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

  const activeProject = projects.find((p) => p.id === activeProjectId) || null
  const activeClient = activeProject ? clients.find((c) => c.id === activeProject.clientId) : null

  const antigravity = detections.find((d) => d.kind === 'local-antigravity')
  const codex = detections.find((d) => d.kind === 'local-codex')
  const localReadyCount = [antigravity, codex].filter((d) => d?.available).length

  const stages: Array<{
    key: ProjectStage
    index: string
    label: string
    done: boolean
    icon: React.ReactNode
  }> = activeProject
    ? [
        {
          key: 'brief',
          index: '01',
          label: 'Brief 拆解与对齐',
          done: activeProject.brief.isAligned,
          icon: <ClipboardList className="w-3.5 h-3.5" />
        },
        {
          key: 'strategy',
          index: '02',
          label: '策略与创意工坊',
          done: activeProject.strategies.length > 0,
          icon: <Sparkles className="w-3.5 h-3.5" />
        },
        {
          key: 'execution',
          index: '03',
          label: '初始报价与物料',
          done: activeProject.execution.budgetItems.length > 0,
          icon: <Layers className="w-3.5 h-3.5" />
        }
      ]
    : []

  return (
    <aside className="w-[232px] shrink-0 h-full flex flex-col border-r border-black/[0.08] dark:border-white/[0.08] bg-[#F2F2EF]/80 dark:bg-[#191A1E]/75 backdrop-blur-2xl">
      {/* macOS Traffic Lights Clearance & Draggable Header */}
      <div
        className={`h-11 shrink-0 flex items-center justify-between px-3 app-drag ${
          platform === 'darwin' ? 'pl-[76px]' : 'pl-3.5'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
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

      {/* Quick Search / Command Palette Trigger */}
      <div className="px-3 pb-2.5">
        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-zinc-500 dark:text-zinc-400 text-[12px] transition-colors"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 opacity-70" />
            <span>快速跳转 / 指令…</span>
          </span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/70 dark:bg-white/10 text-zinc-500 dark:text-zinc-300 border border-black/[0.06] dark:border-white/[0.08]">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-2.5 space-y-5 pb-3">
        {/* Global Workspace Nav */}
        <div>
          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            工作空间
          </div>
          <div className="space-y-0.5">
            <NavButton
              active={navSection === 'projects'}
              icon={<Briefcase className="w-3.5 h-3.5" />}
              label="全部活动项目"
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
        </div>

        {/* Active Project Workflow */}
        {activeProject && (
          <div>
            <div className="px-2 pb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                当前客策闭环
              </span>
              <button
                onClick={() => void window.aeStudio.openProjectFolder(activeProject.id)}
                title="在访达中打开项目本地目录"
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
              >
                <FolderOpen className="w-3 h-3" />
              </button>
            </div>

            <div className="mb-2 px-2.5 py-2 rounded-lg bg-white/75 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.07]">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400" />
                <span className="text-[11px] font-medium text-[#225d4e] dark:text-emerald-400">
                  {EVENT_DOMAIN_PRESETS[activeProject.eventType].shortLabel}
                </span>
                {activeClient && (
                  <span className="text-[11px] text-zinc-400 truncate">· {activeClient.name}</span>
                )}
              </div>
              <div className="text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-100 leading-snug line-clamp-2">
                {activeProject.name}
              </div>
            </div>

            <div className="space-y-0.5">
              {stages.map((st) => {
                const isSelected = navSection === 'project-workspace' && activeStage === st.key
                return (
                  <button
                    key={st.key}
                    onClick={() => {
                      setNavSection('project-workspace')
                      setActiveStage(st.key)
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] transition-all ${
                      isSelected
                        ? 'bg-[#225d4e] text-white font-medium shadow-xs'
                        : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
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
                          isSelected ? 'text-emerald-200' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Recent Projects Switcher */}
        <div>
          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            活动项目切换
          </div>
          <div className="space-y-0.5">
            {projects.map((p) => {
              const isCurrent = p.id === activeProjectId && navSection === 'project-workspace'
              return (
                <button
                  key={p.id}
                  onClick={() => selectProject(p.id)}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[12px] transition-colors ${
                    isCurrent
                      ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-900 dark:text-white font-medium'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  <span className="truncate flex-1">{p.name}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Bottom Local Agent Status + Settings */}
      <div className="p-2.5 border-t border-black/[0.06] dark:border-white/[0.07] space-y-1">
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
            <span>AI Agent 与模型路由</span>
          </span>
          <span className="flex items-center gap-1 text-[10.5px]">
            <span
              className={`w-2 h-2 rounded-full ${
                localReadyCount > 0 ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
            <span className="text-zinc-400">{localReadyCount > 0 ? `${localReadyCount} 就绪` : '离线兜底'}</span>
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
        ? 'bg-black/[0.08] dark:bg-white/[0.11] text-zinc-900 dark:text-white font-medium'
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
