import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  FolderOpen,
  Loader2,
  Maximize2,
  MessageSquare,
  PanelLeft,
  RotateCcw
} from 'lucide-react'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import { AgentCopilotDrawer } from './components/AgentCopilotDrawer'
import { CommandPalette } from './components/CommandPalette'
import { LaunchSplash } from './components/LaunchSplash'
import { NewProjectModal } from './components/NewProjectModal'
import { Sidebar } from './components/Sidebar'
import { TaskProgressOverlay } from './components/TaskProgressOverlay'
import { OverflowMenu } from './components/ui/OverflowMenu'
import { AgentLandingView } from './features/agent/AgentLandingView'
import { BriefView } from './features/brief/BriefView'
import { ClientsView } from './features/clients/ClientsView'
import { ExecutionView } from './features/execution/ExecutionView'
import { LibraryView } from './features/library/LibraryView'
import { OnboardingView } from './features/onboarding/OnboardingView'
import { ProjectsOverview } from './features/projects/ProjectsOverview'
import { SettingsView } from './features/settings/SettingsView'
import { StrategyLabView } from './features/strategy/StrategyLabView'
import { isFullScreenProgressCapability, useWorkspaceStore } from './store/useWorkspaceStore'

function formatMiniElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function App(): React.ReactElement {
  const {
    initialized,
    bootPhase,
    splashVisible,
    splashReplayNonce,
    onboardingDevMode,
    onboardingOpen,
    platform,
    clients,
    projects,
    settings,
    navSection,
    selectedClientId,
    activeProjectId,
    activeStage,
    sidebarCollapsed,
    agentDrawerOpen,
    isAgentRunning,
    activeRunMeta,
    latestLiveStatus,
    taskProgressMinimized,
    toasts,
    bootstrap,
    dismissSplash,
    reopenOnboarding,
    pushStreamEvent,
    setSidebarCollapsed,
    setAgentDrawerOpen,
    setTaskProgressMinimized,
    setCommandPaletteOpen,
    setNewProjectModalOpen,
    setNavSection,
    openClient,
    setActiveStage,
    openAgentWithProject,
    dismissToast
  } = useWorkspaceStore()

  const showMinimizedPill = Boolean(
    isAgentRunning &&
      activeRunMeta &&
      activeRunMeta.source === 'workspace' &&
      isFullScreenProgressCapability(activeRunMeta.capability) &&
      taskProgressMinimized
  )
  const [bgElapsedSec, setBgElapsedSec] = useState(0)

  useEffect(() => {
    if (!showMinimizedPill || !activeRunMeta?.startedAt) return
    const startMs = Date.parse(activeRunMeta.startedAt) || Date.now()
    const sync = (): void => setBgElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)))
    sync()
    const timer = setInterval(sync, 1000)
    return () => clearInterval(timer)
  }, [showMinimizedPill, activeRunMeta?.startedAt])

  useEffect(() => {
    void bootstrap()
    const unsubscribe = window.aeStudio.onAgentStreamEvent((evt) => {
      pushStreamEvent(evt)
    })
    return () => unsubscribe()
  }, [bootstrap, pushStreamEvent])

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (
        splashVisible ||
        onboardingOpen ||
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('[data-library-overlay]')
      ) {
        return
      }
      const mod = e.metaKey || e.ctrlKey
      if (!mod) return

      if (e.key === '0') {
        e.preventDefault()
        setNavSection('agent')
      } else if (e.key.toLowerCase() === 'k') {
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
        if (navSection !== 'agent') setAgentDrawerOpen(!agentDrawerOpen)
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
    sidebarCollapsed,
    splashVisible,
    onboardingOpen
  ])

  const activeProject = projects.find((p) => p.id === activeProjectId) || null
  const activeClient = activeProject
    ? clients.find((c) => c.id === activeProject.clientId)
    : undefined
  const selectedClient = selectedClientId
    ? clients.find((c) => c.id === selectedClientId)
    : undefined

  const toastOverlay =
    toasts.length > 0 ? (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] flex flex-col gap-1.5 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            onClick={() => dismissToast(t.id)}
            className="pointer-events-auto cursor-pointer flex items-center gap-2.5 px-3.5 py-2 rounded-lg border border-black/[0.12] dark:border-white/[0.12] bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[12px] shadow-sm"
          >
            {t.tone === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 dark:text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600 shrink-0" />
            )}
            <span className="max-w-[420px] truncate">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  t.action!.onClick()
                  dismissToast(t.id)
                }}
                className="ml-1 px-2 py-0.5 rounded bg-white/15 dark:bg-black/10 hover:bg-white/25 dark:hover:bg-black/20 text-[11.5px] font-medium shrink-0 transition-colors"
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    ) : null

  return (
    <>
      {!initialized ? (
        <div className="h-screen w-screen overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]" />
      ) : onboardingOpen ? (
        <OnboardingView />
      ) : (
        <div
          className="h-screen w-screen flex overflow-hidden bg-transparent text-zinc-900 dark:text-zinc-100"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => event.preventDefault()}
        >
          {/* Fixed Left macOS Translucent Sidebar */}
          {!sidebarCollapsed && <Sidebar />}

          {/* Main Content Shell */}
          <div className="flex-1 min-w-0 h-full flex flex-col bg-[#F7F7F5] dark:bg-[#111214]">
            {/* Fixed Unified Top Toolbar (Zero competing Primary CTA) */}
            <header
              className={`h-11 shrink-0 pr-3 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/90 dark:bg-[#141518]/95 flex items-center justify-between gap-3 app-drag ${
                sidebarCollapsed && platform === 'darwin' ? 'pl-[80px]' : 'pl-3'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                  title="切换侧边栏 (⌘\)"
                  aria-label="切换侧边栏"
                  className="app-no-drag w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                >
                  <PanelLeft className="w-4 h-4" />
                </button>

                {navSection === 'project-workspace' && activeProject ? (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setNavSection('projects')}
                      className="app-no-drag text-[12px] text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors shrink-0 hidden sm:inline"
                    >
                      项目
                    </button>
                    <span className="text-zinc-300 dark:text-zinc-600 hidden sm:inline">/</span>
                    <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {activeProject.name}
                    </span>
                    {activeClient && (
                      <button
                        type="button"
                        onClick={() => openClient(activeClient.id)}
                        title="打开该客户全页档案"
                        className="app-no-drag text-[12px] text-zinc-400 hover:text-[#225d4e] dark:hover:text-emerald-300 truncate hidden md:inline transition-colors"
                      >
                        · {activeClient.name}
                      </button>
                    )}
                    <span className="text-[11px] text-zinc-400 shrink-0 hidden lg:inline">
                      · {EVENT_DOMAIN_PRESETS[activeProject.eventType].shortLabel}
                    </span>
                  </div>
                ) : navSection === 'clients' && selectedClient ? (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => openClient(null)}
                      className="app-no-drag text-[12px] text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors shrink-0 hidden sm:inline"
                    >
                      客户大脑
                    </button>
                    <span className="text-zinc-300 dark:text-zinc-600 hidden sm:inline">/</span>
                    <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {selectedClient.name}
                    </span>
                    <span className="text-[11.5px] text-zinc-400 truncate hidden md:inline">
                      · {selectedClient.industry}
                    </span>
                  </div>
                ) : (
                  <span className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
                    {navSection === 'agent'
                      ? 'Agent'
                      : navSection === 'projects'
                        ? '项目'
                        : navSection === 'clients'
                          ? '客户大脑'
                          : navSection === 'library'
                            ? '资产库'
                            : '设置'}
                  </span>
                )}
              </div>

              {/* Right Toolbar Actions (Strictly Ghost / Overflow, never solid brand fill) */}
              <div className="flex items-center gap-1.5 app-no-drag shrink-0">
                {showMinimizedPill && activeRunMeta && (
                  <button
                    type="button"
                    onClick={() => setTaskProgressMinimized(false)}
                    title={
                      latestLiveStatus?.text || `${activeRunMeta.title}正在后台运行，点击展开全屏进度`
                    }
                    className="h-7 px-2.5 rounded-md border border-black/[0.09] dark:border-white/[0.11] bg-black/[0.03] dark:bg-white/[0.05] hover:border-[#225d4e]/50 text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors max-w-[260px]"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#225d4e] dark:text-emerald-400 shrink-0" />
                    <span className="truncate font-medium">后台运行 · {activeRunMeta.title}</span>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">
                      {formatMiniElapsed(bgElapsedSec)}
                    </span>
                    <Maximize2 className="w-3 h-3 text-zinc-400 shrink-0" />
                  </button>
                )}

                {onboardingDevMode && (
                  <button
                    type="button"
                    onClick={() => reopenOnboarding({ replaySplash: true })}
                    title="新手引导测试模式（本地数据已隔离）：点击重播开屏与引导"
                    className="h-7 px-2 rounded-md border border-[#225d4e]/25 dark:border-emerald-400/25 bg-[#225d4e]/[0.06] dark:bg-emerald-400/[0.08] text-[#225d4e] dark:text-emerald-300 text-[11px] font-mono inline-flex items-center gap-1 hover:bg-[#225d4e]/[0.12] dark:hover:bg-emerald-400/15 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>DEV 重播引导</span>
                  </button>
                )}

                {navSection === 'project-workspace' && activeProject && (
                  <OverflowMenu
                    label="项目更多操作"
                    items={[
                      {
                        id: 'open-in-agent',
                        label: '在 Agent 中对话',
                        icon: <MessageSquare className="w-3.5 h-3.5" />,
                        onSelect: () => openAgentWithProject(activeProject.id)
                      },
                      {
                        id: 'open-folder',
                        label: '打开本地项目目录',
                        icon: <FolderOpen className="w-3.5 h-3.5" />,
                        onSelect: () => void window.aeStudio.openProjectFolder(activeProject.id)
                      }
                    ]}
                  />
                )}

                {navSection !== 'agent' && (
                  <button
                    type="button"
                    onClick={() => setAgentDrawerOpen(!agentDrawerOpen)}
                    title="切换右侧协作者 (⌘I)"
                    className={`h-7 px-2 rounded-md inline-flex items-center gap-1.5 text-[12px] transition-colors ${
                      agentDrawerOpen || isAgentRunning
                        ? 'bg-black/[0.07] dark:bg-white/[0.1] text-[#225d4e] dark:text-emerald-300 font-medium'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    {isAgentRunning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Bot className="w-3.5 h-3.5" />
                    )}
                    <span>{isAgentRunning ? '推演中' : '协作者'}</span>
                  </button>
                )}
              </div>
            </header>

            {/* Main Workspace Viewport (Locked, inner views manage local scroll) */}
            <main className="flex-1 min-h-0 overflow-hidden">
              {navSection === 'agent' && <AgentLandingView />}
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
              {navSection === 'project-workspace' && !activeProject && <AgentLandingView />}
            </main>
          </div>

          {/* Collapsible Right Copilot Drawer (Hidden on Agent Landing View) */}
          {navSection !== 'agent' && <AgentCopilotDrawer />}

          {/* Modals & Full-Screen Task Progress */}
          <CommandPalette />
          <NewProjectModal />
          <TaskProgressOverlay />
        </div>
      )}

      {/* Stable Launch Splash Overlay (never remounts across initialization transition) */}
      {splashVisible && (
        <LaunchSplash
          bootPhase={bootPhase}
          initialized={initialized}
          waitForAgents={!onboardingOpen}
          onboardingDevMode={onboardingDevMode}
          replayKey={splashReplayNonce}
          onComplete={dismissSplash}
        />
      )}

      {/* Minimal Flat Floating Toasts */}
      {toastOverlay}
    </>
  )
}
