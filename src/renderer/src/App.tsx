import React, { useEffect } from 'react'
import {
  Bot,
  CheckCircle2,
  FolderOpen,
  PanelLeft,
  PanelRight,
  Sparkles,
  AlertCircle
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import { AgentCopilotDrawer } from './components/AgentCopilotDrawer'
import { CommandPalette } from './components/CommandPalette'
import { NewProjectModal } from './components/NewProjectModal'
import { Sidebar } from './components/Sidebar'
import { BriefView } from './features/brief/BriefView'
import { ClientsView } from './features/clients/ClientsView'
import { ExecutionView } from './features/execution/ExecutionView'
import { LibraryView } from './features/library/LibraryView'
import { ProjectsOverview } from './features/projects/ProjectsOverview'
import { SettingsView } from './features/settings/SettingsView'
import { StrategyLabView } from './features/strategy/StrategyLabView'
import { useWorkspaceStore } from './store/useWorkspaceStore'

export default function App(): React.ReactElement {
  const {
    initialized,
    platform,
    clients,
    projects,
    settings,
    navSection,
    activeProjectId,
    activeStage,
    sidebarCollapsed,
    agentDrawerOpen,
    isAgentRunning,
    toasts,
    bootstrap,
    pushStreamEvent,
    setSidebarCollapsed,
    setAgentDrawerOpen,
    setCommandPaletteOpen,
    setNewProjectModalOpen,
    setNavSection,
    setActiveStage,
    dismissToast
  } = useWorkspaceStore()

  useEffect(() => {
    void bootstrap()
    const unsubscribe = window.aeStudio.onAgentStreamEvent((evt) => {
      pushStreamEvent(evt)
    })
    return () => unsubscribe()
  }, [bootstrap, pushStreamEvent])

  // Sync macOS / Windows light & dark appearance with settings.theme
  useEffect(() => {
    const mode = settings?.theme || 'system'
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = (): void => {
      const dark = mode === 'dark' || (mode === 'system' && media.matches)
      document.documentElement.classList.toggle('dark', dark)
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [settings?.theme])

  // macOS & Windows global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.isComposing || document.querySelector('[data-library-overlay]')) return
      const mod = e.metaKey || e.ctrlKey
      if (!mod) return

      if (e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen(true)
      } else if (e.key.toLowerCase() === 'n' && (!e.shiftKey || navSection !== 'library')) {
        e.preventDefault()
        setNewProjectModalOpen(true)
      } else if (e.key === '\\') {
        e.preventDefault()
        setSidebarCollapsed(!sidebarCollapsed)
      } else if (e.key.toLowerCase() === 'i') {
        e.preventDefault()
        setAgentDrawerOpen(!agentDrawerOpen)
      } else if (e.key === ',') {
        e.preventDefault()
        setNavSection('settings')
      } else if (e.key === '1' && activeProjectId) {
        e.preventDefault()
        setNavSection('project-workspace')
        setActiveStage('brief')
      } else if (e.key === '2' && activeProjectId) {
        e.preventDefault()
        setNavSection('project-workspace')
        setActiveStage('strategy')
      } else if (e.key === '3' && activeProjectId) {
        e.preventDefault()
        setNavSection('project-workspace')
        setActiveStage('execution')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    activeProjectId,
    agentDrawerOpen,
    navSection,
    setActiveStage,
    setAgentDrawerOpen,
    setCommandPaletteOpen,
    setNavSection,
    setNewProjectModalOpen,
    setSidebarCollapsed,
    sidebarCollapsed
  ])

  const activeProject = projects.find((p) => p.id === activeProjectId) || null
  const activeClient = activeProject
    ? clients.find((c) => c.id === activeProject.clientId)
    : undefined

  if (!initialized) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#F7F7F5] dark:bg-[#141518] text-zinc-500 dark:text-zinc-400 text-[13px]">
        正在加载 AE Studio 工作空间…
      </div>
    )
  }

  return (
    <div
      className="h-screen w-screen flex overflow-hidden bg-transparent text-zinc-900 dark:text-zinc-100"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => event.preventDefault()}
    >
      {/* Left Translucent macOS Sidebar */}
      {!sidebarCollapsed && <Sidebar />}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 h-full flex flex-col bg-[#F7F7F5] dark:bg-[#141518]">
        {/* Unified macOS Native Top Toolbar */}
        <header
          className={`h-11 shrink-0 pr-3.5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/85 dark:bg-[#18191D]/90 backdrop-blur-md flex items-center justify-between gap-3 app-drag ${
            sidebarCollapsed && platform === 'darwin' ? 'pl-[80px]' : 'pl-3.5'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              title="切换侧边栏 (⌘\)"
              className="app-no-drag w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            {navSection === 'project-workspace' && activeProject ? (
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setNavSection('projects')}
                  className="app-no-drag text-[12px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors shrink-0 hidden sm:inline"
                >
                  项目
                </button>
                <span className="text-zinc-300 dark:text-zinc-600 hidden sm:inline">/</span>
                <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {activeProject.name}
                </span>
                {activeClient && (
                  <span className="text-[12px] text-zinc-400 truncate hidden md:inline">
                    · {activeClient.name}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-md bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 text-[11px] font-medium shrink-0 hidden lg:inline">
                  {EVENT_DOMAIN_PRESETS[activeProject.eventType].shortLabel}
                </span>
              </div>
            ) : (
              <span className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
                {navSection === 'projects'
                  ? '活动项目总览'
                  : navSection === 'clients'
                    ? '客户大脑 · Brand Hub'
                    : navSection === 'library'
                      ? '个人灵感与案例库'
                      : 'AI 本地 Agent 与模型路由'}
              </span>
            )}
          </div>

          {/* Right Toolbar Actions */}
          <div className="flex items-center gap-1.5 app-no-drag shrink-0">
            {navSection === 'project-workspace' && activeProject && (
              <button
                onClick={() => void window.aeStudio.openProjectFolder(activeProject.id)}
                title="打开本地项目文件夹（含 Agent 上下文与导出文件）"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">本地目录</span>
              </button>
            )}

            <button
              onClick={() => setAgentDrawerOpen(!agentDrawerOpen)}
              title="打开或收起 AI 协作者抽屉 (⌘I)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors ${
                agentDrawerOpen || isAgentRunning
                  ? 'bg-[#225d4e] text-white'
                  : 'border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/50 hover:text-[#225d4e] dark:hover:text-emerald-300'
              }`}
            >
              {isAgentRunning ? (
                <Sparkles className="w-3.5 h-3.5 animate-pulse" />
              ) : (
                <Bot className="w-3.5 h-3.5" />
              )}
              <span>{isAgentRunning ? 'AI 推演中' : 'AI 协作者'}</span>
              <PanelRight className="w-3.5 h-3.5 opacity-65" />
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-h-0 overflow-hidden">
          {navSection === 'projects' && <ProjectsOverview />}
          {navSection === 'clients' && <ClientsView />}
          {navSection === 'library' && <LibraryView />}
          {navSection === 'settings' && <SettingsView />}
          {navSection === 'project-workspace' && activeProject && (
            <>
              {activeStage === 'brief' && <BriefView project={activeProject} />}
              {activeStage === 'strategy' && (
                <StrategyLabView project={activeProject} client={activeClient} />
              )}
              {activeStage === 'execution' && <ExecutionView project={activeProject} />}
            </>
          )}
          {navSection === 'project-workspace' && !activeProject && <ProjectsOverview />}
        </main>
      </div>

      {/* Right Collapsible Agent Copilot Drawer */}
      <AgentCopilotDrawer />

      {/* Overlays */}
      <CommandPalette />
      <NewProjectModal />

      {/* macOS Floating Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              onClick={() => dismissToast(t.id)}
              className="pointer-events-auto cursor-pointer flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-900/92 dark:bg-zinc-100/95 text-white dark:text-zinc-900 text-[12.5px] shadow-xl backdrop-blur-md"
            >
              {t.tone === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 dark:text-rose-600" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
              )}
              <span className="max-w-[520px] truncate">{t.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
