import React, { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  Bookmark,
  Briefcase,
  Building2,
  Check,
  MessageSquare,
  Plus,
  Search,
  Settings
} from 'lucide-react'
import type { ProjectStage } from '@shared/types'
import {
  PROJECT_STAGE_META,
  type ProjectProgress,
  type StageProgress,
  getProjectProgress
} from '../features/projects/projectProgress'
import {
  type ProjectWorkspaceStage,
  useWorkspaceStore
} from '../store/useWorkspaceStore'
import { BrandMark } from './ui/BrandMark'
import { TickMeter } from './ui/TickMeter'
import { useBecameTrue } from './ui/motion'
import { shortcut } from './ui/shortcut'

type PrimaryNavKey = 'agent' | 'projects' | 'clients' | 'library'

interface IndicatorState {
  top: number
  height: number
  ready: boolean
}

function useVerticalIndicator<K extends string>(
  containerRef: React.RefObject<HTMLElement | null>,
  itemRefs: React.MutableRefObject<Partial<Record<K, HTMLElement | null>>>,
  activeKey: K | null,
  deps: readonly unknown[],
  insetY = 6
): { bar: IndicatorState; animate: boolean } {
  const [bar, setBar] = useState<IndicatorState>({ top: 0, height: 0, ready: false })
  const hasMeasuredOnce = useRef(false)

  const measure = useCallback(() => {
    const container = containerRef.current
    const activeEl = activeKey ? itemRefs.current[activeKey] : null
    if (!container || !activeEl) {
      setBar((prev) => (prev.ready ? { top: prev.top, height: prev.height, ready: false } : prev))
      return
    }
    const cRect = container.getBoundingClientRect()
    const aRect = activeEl.getBoundingClientRect()
    if (aRect.height <= 0) return
    const rawTop = aRect.top - cRect.top + container.scrollTop
    const height = Math.max(8, aRect.height - insetY * 2)
    const top = rawTop + (aRect.height - height) / 2
    setBar((prev) => {
      if (
        prev.ready &&
        Math.abs(prev.top - top) < 0.5 &&
        Math.abs(prev.height - height) < 0.5
      ) {
        return prev
      }
      return { top, height, ready: true }
    })
  }, [containerRef, itemRefs, activeKey, insetY])

  useLayoutEffect(() => {
    measure()
    let raf = 0
    if (activeKey) {
      raf = requestAnimationFrame(() => {
        hasMeasuredOnce.current = true
      })
    }
    return () => {
      if (raf) cancelAnimationFrame(raf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps])

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(container)
    for (const el of Object.values(itemRefs.current)) {
      if (el instanceof HTMLElement) ro.observe(el)
    }
    return () => ro.disconnect()
  }, [containerRef, itemRefs, measure, activeKey])

  return { bar, animate: hasMeasuredOnce.current }
}

interface SidebarProps {
  collapsed?: boolean
}

export const Sidebar: React.FC<SidebarProps> = ({ collapsed = false }) => {
  const {
    platform,
    projects,
    clients,
    libraryItems,
    detections,
    isDetectingProviders,
    navSection,
    activeProjectId,
    activeStage,
    isAgentRunning,
    activeRunMeta,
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

  const primaryNavRef = useRef<HTMLDivElement>(null)
  const primaryItemRefs = useRef<Partial<Record<PrimaryNavKey, HTMLButtonElement | null>>>({})
  const activePrimaryKey: PrimaryNavKey | null =
    navSection === 'agent' ||
    navSection === 'projects' ||
    navSection === 'clients' ||
    navSection === 'library'
      ? navSection
      : null

  const { bar: primaryBar, animate: primaryAnimate } = useVerticalIndicator<PrimaryNavKey>(
    primaryNavRef,
    primaryItemRefs,
    activePrimaryKey,
    [savedThreads.length, collapsed],
    6
  )

  return (
    <div
      aria-hidden={collapsed}
      inert={collapsed}
      style={{
        transition: 'width 240ms var(--ease-move), opacity 180ms ease'
      }}
      className={`shrink-0 h-full overflow-hidden ${
        collapsed ? 'w-0 opacity-0 pointer-events-none' : 'w-[220px] opacity-100'
      }`}
    >
      <aside className="w-[220px] h-full flex flex-col border-r border-black/[0.07] dark:border-white/[0.08] bg-[#F2F2EF]/88 dark:bg-[#141518]/94 backdrop-blur-2xl">
        {/* macOS Traffic Lights Clearance & App Title */}
        <div
          className={`h-11 shrink-0 flex items-center justify-between pr-2.5 app-drag ${
            platform === 'darwin' ? 'pl-[76px]' : 'pl-3.5'
          }`}
        >
          <button
            type="button"
            onClick={() => setNavSection('agent')}
            className="app-no-drag group/logo flex items-center gap-1.5 min-w-0 text-left"
          >
            <BrandMark interactive className="w-[16px] h-[16px] shrink-0" />
            <span className="text-[13px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              AE Studio
            </span>
          </button>
          <button
            type="button"
            onClick={() => setNewProjectModalOpen(true)}
            title={`新建项目 (${shortcut(platform, 'N')})`}
            aria-label="新建项目"
            className="app-no-drag ae-press group w-6 h-6 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.055] dark:hover:bg-white/[0.08]"
          >
            <Plus className="w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
          </button>
        </div>

        {/* Quick Command Trigger */}
        <div className="px-2.5 pb-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="ae-press ae-btn-secondary w-full h-7 flex items-center justify-between px-2 rounded-md border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.035] hover:bg-white dark:hover:bg-white/[0.065] hover:border-black/[0.12] dark:hover:border-white/[0.13] text-zinc-500 dark:text-zinc-400 text-[12px]"
          >
            <span className="flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 opacity-65" />
              <span>搜索</span>
            </span>
            <kbd className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 px-1 py-px rounded bg-black/[0.04] dark:bg-white/[0.06]">
              {shortcut(platform, 'K')}
            </kbd>
          </button>
        </div>

        {/* Local Scrollable Navigation */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2 space-y-5 pb-3">
          {/* Primary Destinations with Shared Gliding Vertical Indicator */}
          <div ref={primaryNavRef} className="relative space-y-0.5">
            {primaryBar.ready && (
              <span
                aria-hidden="true"
                style={{
                  transform: `translate3d(0, ${primaryBar.top}px, 0)`,
                  height: `${primaryBar.height}px`,
                  transition: primaryAnimate
                    ? 'transform var(--dur-move) var(--ease-move), height var(--dur-move) var(--ease-move)'
                    : 'none'
                }}
                className="pointer-events-none absolute left-0 top-0 z-10 w-[2px] rounded-full bg-[#225d4e] dark:bg-emerald-400"
              />
            )}

            <div className="space-y-0.5">
              <NavButton
                buttonRef={(el) => {
                  primaryItemRefs.current.agent = el
                }}
                active={navSection === 'agent'}
                icon={<MessageSquare className="w-3.5 h-3.5" />}
                label="Agent"
                shortcutHint={shortcut(platform, '0')}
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
                        className={`ae-press w-full text-left px-2 py-1 rounded-md text-[11.5px] truncate ${
                          isActiveThread
                            ? 'bg-black/[0.065] dark:bg-white/[0.1] text-[#225d4e] dark:text-emerald-300 font-medium'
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
                      className="ae-press w-full text-left px-2 py-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 tabular-nums"
                    >
                      全部历史 ({savedThreads.length})
                    </button>
                  )}
                </div>
              )}
            </div>
            <NavButton
              buttonRef={(el) => {
                primaryItemRefs.current.projects = el
              }}
              active={navSection === 'projects'}
              icon={<Briefcase className="w-3.5 h-3.5" />}
              label="项目"
              badge={String(projects.length)}
              onClick={() => setNavSection('projects')}
            />
            <NavButton
              buttonRef={(el) => {
                primaryItemRefs.current.clients = el
              }}
              active={navSection === 'clients'}
              icon={<Building2 className="w-3.5 h-3.5" />}
              label="客户"
              badge={String(clients.length)}
              onClick={() => setNavSection('clients')}
            />
            <NavButton
              buttonRef={(el) => {
                primaryItemRefs.current.library = el
              }}
              active={navSection === 'library'}
              icon={<Bookmark className="w-3.5 h-3.5" />}
              label="资产库"
              badge={String(libraryItems.length)}
              onClick={() => setNavSection('library')}
            />
          </div>

          {/* Projects List (Hairline indent rail, smooth stage accordion) */}
          <div className="space-y-1">
            <div className="px-2 pb-0.5 text-[10.5px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
              <span>活动项目</span>
              <span className="font-mono tabular-nums opacity-80">{projects.length}</span>
            </div>

            <div className="space-y-0.5">
              {projects.map((project) => {
                const isActiveProject = project.id === activeProjectId
                const inWorkspace = isActiveProject && navSection === 'project-workspace'
                const onOverview = inWorkspace && activeStage === 'overview'
                const progress = getProjectProgress(project)
                const isRunningThis = Boolean(
                  isAgentRunning && activeRunMeta?.projectId === project.id
                )

                return (
                  <div key={project.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (inWorkspace) {
                          setActiveStage('overview')
                        } else {
                          selectProject(project.id)
                        }
                      }}
                      className={`ae-press group relative w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left ${
                        onOverview
                          ? 'bg-black/[0.055] dark:bg-white/[0.07] text-zinc-900 dark:text-zinc-100 font-medium'
                          : inWorkspace
                            ? 'text-zinc-900 dark:text-zinc-100 font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[#225d4e] dark:bg-emerald-400 origin-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          onOverview ? 'opacity-100 scale-y-100' : 'opacity-0 scale-y-50'
                        }`}
                      />
                      <TickMeter
                        size="2xs"
                        steps={progress.tickSteps}
                        activeIndex={progress.activeIndex}
                      />
                      <span className="flex-1 min-w-0 text-[12.5px] truncate">{project.name}</span>
                      {isRunningThis && (
                        <span
                          title="AI 任务进行中"
                          aria-label="AI 任务进行中"
                          className="w-1.5 h-1.5 rounded-full bg-[var(--ae-meter-fill)] shrink-0"
                        />
                      )}
                    </button>

                    <div className="ae-collapse" data-open={inWorkspace ? 'true' : 'false'}>
                      <div>
                        <ProjectStageList
                          progress={progress}
                          activeStage={activeStage}
                          inWorkspace={inWorkspace}
                          onSelectStage={(stage) => {
                            setNavSection('project-workspace')
                            setActiveStage(stage)
                          }}
                        />
                      </div>
                    </div>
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
            className={`ae-press group relative w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[12px] ${
              navSection === 'settings'
                ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-900 dark:text-zinc-100 font-medium'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[#225d4e] dark:bg-emerald-400 origin-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                navSection === 'settings' ? 'opacity-100 scale-y-100' : 'opacity-0 scale-y-50'
              }`}
            />
            <span className="flex items-center gap-2">
              <Settings className="w-3.5 h-3.5 opacity-75 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-45" />
              <span>设置</span>
            </span>
            <span className="flex items-center gap-1.5 text-[10.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  localReadyCount > 0 ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
              />
              <span>
                {isDetectingProviders
                  ? '探测中'
                  : localReadyCount > 0
                    ? `${localReadyCount} 就绪`
                    : '离线'}
              </span>
            </span>
          </button>
        </div>
      </aside>
    </div>
  )
}

interface ProjectStageListProps {
  progress: ProjectProgress
  activeStage: ProjectWorkspaceStage
  inWorkspace: boolean
  onSelectStage: (stage: ProjectStage) => void
}

const ProjectStageList: React.FC<ProjectStageListProps> = ({
  progress,
  activeStage,
  inWorkspace,
  onSelectStage
}) => {
  const railRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Partial<Record<ProjectStage, HTMLButtonElement | null>>>({})
  const highlightedStage: ProjectStage | null =
    inWorkspace && activeStage !== 'overview' ? activeStage : null
  const { bar, animate } = useVerticalIndicator<ProjectStage>(
    railRef,
    itemRefs,
    highlightedStage,
    [inWorkspace, activeStage],
    5
  )

  return (
    <div
      ref={railRef}
      className="relative ml-[11px] pl-2.5 border-l border-black/[0.08] dark:border-white/[0.09] space-y-0.5 py-0.5"
    >
      {bar.ready && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(0, ${bar.top}px, 0)`,
            height: `${bar.height}px`,
            transition: animate
              ? 'transform var(--dur-move) var(--ease-move), height var(--dur-move) var(--ease-move)'
              : 'none'
          }}
          className="pointer-events-none absolute -left-[1.5px] top-0 z-10 w-[2px] rounded-full bg-[#225d4e] dark:bg-emerald-400"
        />
      )}

      {progress.stages.map((st) => {
        const isSelected = highlightedStage === st.stage
        const isCurrentHint =
          st.state !== 'done' && progress.currentStage === st.stage && !isSelected
        return (
          <StageRow
            key={st.stage}
            stage={st}
            isSelected={isSelected}
            isCurrentHint={isCurrentHint}
            inWorkspace={inWorkspace}
            buttonRef={(el) => {
              itemRefs.current[st.stage] = el
            }}
            onClick={() => onSelectStage(st.stage)}
          />
        )
      })}
    </div>
  )
}

interface StageRowProps {
  stage: StageProgress
  isSelected: boolean
  isCurrentHint: boolean
  inWorkspace: boolean
  buttonRef: (el: HTMLButtonElement | null) => void
  onClick: () => void
}

const StageRow: React.FC<StageRowProps> = ({
  stage,
  isSelected,
  isCurrentHint,
  inWorkspace,
  buttonRef,
  onClick
}) => {
  const isDone = stage.state === 'done'
  const justCompleted = useBecameTrue(isDone)
  const meta = PROJECT_STAGE_META[stage.stage]

  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={inWorkspace ? 0 : -1}
      onClick={onClick}
      className={`ae-press relative w-full flex items-center justify-between px-2 py-1 rounded-md text-[12px] ${
        isSelected
          ? 'bg-black/[0.07] dark:bg-white/[0.1] text-[#225d4e] dark:text-emerald-300 font-medium'
          : 'text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-800 dark:hover:text-zinc-200'
      }`}
    >
      <span className="flex items-center gap-1.5 min-w-0">
        <span className="text-[10px] font-mono tabular-nums opacity-70">{meta.index}</span>
        <span className="truncate">{meta.label}</span>
      </span>
      {isDone ? (
        <Check
          className={`w-3 h-3 shrink-0 text-[#225d4e] dark:text-emerald-400 ${
            justCompleted ? 'ae-check-pop' : ''
          }`}
        />
      ) : isCurrentHint ? (
        <span
          aria-hidden="true"
          className="w-1 h-1 mr-1 rounded-full bg-[var(--ae-meter-active)] shrink-0"
        />
      ) : null}
    </button>
  )
}

interface NavButtonProps {
  active: boolean
  icon: React.ReactNode
  label: string
  badge?: string
  shortcutHint?: string
  buttonRef?: (el: HTMLButtonElement | null) => void
  onClick: () => void
}

const NavButton: React.FC<NavButtonProps> = ({
  active,
  icon,
  label,
  badge,
  shortcutHint,
  buttonRef,
  onClick
}) => (
  <button
    ref={buttonRef}
    type="button"
    onClick={onClick}
    className={`ae-press group relative w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[12.5px] ${
      active
        ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-900 dark:text-zinc-100 font-medium'
        : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
    }`}
  >
    <span className="flex items-center gap-2">
      <span
        className={`transition-transform duration-150 ${
          active
            ? 'text-[#225d4e] dark:text-emerald-400'
            : 'opacity-70 group-hover:opacity-100'
        }`}
      >
        {icon}
      </span>
      <span>{label}</span>
    </span>
    {badge ? (
      <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">{badge}</span>
    ) : shortcutHint ? (
      <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">{shortcutHint}</span>
    ) : null}
  </button>
)
