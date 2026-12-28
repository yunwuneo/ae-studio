import { create } from 'zustand'
import type { LibraryAPI } from '@shared/ipc'
import { EVENT_DOMAIN_PRESETS } from '@shared/presets'
import type {
  AICapability,
  AIProviderKind,
  AISettings,
  AgentArtifactLink,
  AgentChatMessage,
  AgentChatSuggestedAction,
  AgentNavigationIntent,
  AgentRunRecord,
  AgentStreamEvent,
  AgentThread,
  AgentWorkspaceSync,
  ClientProfile,
  CreateProjectInput,
  EventType,
  ExecutionSubView,
  LibraryItem,
  PickedBriefFile,
  Project,
  ProjectStage,
  ProviderDetectionResult,
  ReasoningEffort,
  RunAgentTaskInput,
  StrategySubView
} from '@shared/types'

export type NavSection =
  | 'agent'
  | 'projects'
  | 'clients'
  | 'library'
  | 'settings'
  | 'project-workspace'

export type ProjectWorkspaceStage = 'overview' | ProjectStage

export interface ToastItem {
  id: string
  message: string
  tone: 'info' | 'success' | 'error'
  action?: {
    label: string
    onClick: () => void
  }
}

export interface LiveAgentStatus {
  phase: 'status' | 'tool' | 'thinking' | 'generating'
  text: string
  updatedAt: string
}

export interface LiveActivityEntry {
  id: string
  phase: 'status' | 'tool' | 'thinking' | 'generating'
  text: string
  toolName?: string
  done?: boolean
  timestamp: string
}

export interface ActiveRunMeta {
  projectId: string | null
  clientId?: string | null
  capability: AICapability
  title: string
  instruction?: string
  startedAt: string
  source: 'landing' | 'workspace' | 'client'
}

export function isFullScreenProgressCapability(cap?: AICapability): boolean {
  return cap === 'brief_decode' || cap === 'strategy_research' || cap === 'execution_plan'
}

export type { AgentArtifactLink, AgentChatMessage, AgentThread }

function createEmptyThread(opts?: {
  projectId?: string | null
  clientId?: string | null
  eventType?: EventType
}): AgentThread {
  return {
    id: `thread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: '新对话',
    projectId: opts?.projectId ?? null,
    clientId: opts?.clientId ?? null,
    eventType: opts?.eventType ?? 'popup',
    messages: [],
    updatedAt: new Date().toISOString()
  }
}

function extractLatestThinkingLine(buffer: string): string {
  const cleaned = buffer
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/```/g, ' ')
    .replace(/\r/g, '\n')
  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[{}\[\]",:]+$/.test(l))
  if (lines.length === 0) return '正在分析上下文与关键约束…'
  const last = lines[lines.length - 1]
  if (last.length < 6 && lines.length >= 2) {
    return `${lines[lines.length - 2]} ${last}`.slice(-100)
  }
  return last.length > 100 ? `…${last.slice(-98)}` : last
}

function inferProjectSeedFromInput(
  text: string,
  files: PickedBriefFile[],
  fallbackEventType: EventType,
  clientId: string
): CreateProjectInput {
  const cleaned = text.replace(/^\/(?:brief|strategy|execution)\s*/i, '').trim()

  const eventType: EventType = /路演|巡展|多城|roadshow/i.test(cleaned)
    ? 'roadshow'
    : /展会|展位|特装|报馆|参展|booth/i.test(cleaned)
      ? 'booth'
      : /快闪|pop-?up/i.test(cleaned)
        ? 'popup'
        : fallbackEventType

  const cityMatch = cleaned.match(
    /(上海|北京|深圳|广州|杭州|成都|南京|苏州|武汉|重庆|西安|厦门|长沙|青岛|天津)/
  )
  const city = cityMatch?.[1] || '上海'

  const areaMatch = cleaned.match(/(\d{2,4})\s*(?:㎡|平米|平方米|平)/)
  const venueAreaSqm = areaMatch ? Number(areaMatch[1]) : eventType === 'booth' ? 36 : 50

  let budgetMin = 200000
  let budgetMax = 350000
  const rangeMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*[-~～至到]\s*(\d+(?:\.\d+)?)\s*万/)
  const singleMatch = cleaned.match(/(?:预算|费用|控制在|大约|约)?\s*(\d+(?:\.\d+)?)\s*万/)
  if (rangeMatch) {
    const a = Math.round(Number(rangeMatch[1]) * 10000)
    const b = Math.round(Number(rangeMatch[2]) * 10000)
    if (a > 0 && b >= a) {
      budgetMin = a
      budgetMax = b
    }
  } else if (singleMatch) {
    const val = Math.round(Number(singleMatch[1]) * 10000)
    if (val > 0) {
      budgetMin = Math.round(val * 0.8)
      budgetMax = val
    }
  }

  const venueType =
    eventType === 'booth'
      ? '展馆特装展位'
      : eventType === 'roadshow'
        ? '商圈中庭 / 户外广场'
        : '商圈室内中庭'

  const firstLine = cleaned
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0)

  let name = ''
  if (files[0]?.name) {
    name = files[0].name.replace(/\.[^.]+$/, '').slice(0, 28)
  } else if (firstLine) {
    name = firstLine
      .replace(/^(?:帮我|请帮我|麻烦|新建|立项|拆解|做个|做一个|接了一个|客户发来)\s*/g, '')
      .replace(/[。！？，,；;].*$/, '')
      .trim()
      .slice(0, 26)
  }
  if (!name || name.length < 3) {
    name = `${city}${EVENT_DOMAIN_PRESETS[eventType].shortLabel}项目`
  }

  const target = new Date()
  target.setDate(target.getDate() + 45)
  const targetDate = target.toISOString().slice(0, 10)

  return {
    name,
    clientId,
    eventType,
    city,
    targetDate,
    budgetMin,
    budgetMax,
    venueType,
    venueAreaSqm,
    rawBriefText: cleaned
  }
}

function shouldAutoCreateProjectFromMessage(
  text: string,
  files: PickedBriefFile[],
  forceCapability?: AICapability
): boolean {
  if (files.length > 0) return true
  if (forceCapability === 'brief_decode') return true
  if (/^\/brief\b/i.test(text.trim())) return true
  return false
}

function buildArtifactForCapability(project: Project, capability: AICapability): AgentArtifactLink {
  if (capability === 'brief_decode') {
    const gaps = project.brief.decoded?.missingGaps.length ?? 0
    const qs = project.brief.alignmentQuestions.length
    return {
      projectId: project.id,
      projectName: project.name,
      stage: 'brief',
      title: 'Brief 结构化拆解完成',
      meta: `${qs} 项对齐追问 · ${gaps} 项信息缺口`,
      ctaLabel: '进入 Brief 对齐'
    }
  }
  if (capability === 'strategy_research' || capability === 'creative_refine') {
    const primary = project.strategies.find((s) => s.isPrimary) || project.strategies[0]
    return {
      projectId: project.id,
      projectName: project.name,
      stage: 'strategy',
      title: primary ? `主推：${primary.title}` : '策略创意已更新',
      meta: `${project.strategies.length} 套方向 · ${project.deckSlides.length} 页 PPT`,
      ctaLabel: '进入策略工坊'
    }
  }
  const minSum = project.execution.budgetItems.reduce((s, i) => s + i.quantity * i.unitPriceMin, 0)
  const maxSum = project.execution.budgetItems.reduce((s, i) => s + i.quantity * i.unitPriceMax, 0)
  return {
    projectId: project.id,
    projectName: project.name,
    stage: 'execution',
    title: '报价与物料台账已生成',
    meta: `¥${(minSum / 10000).toFixed(1)}–${(maxSum / 10000).toFixed(1)}万 · ${project.execution.materials.length} 项物料`,
    ctaLabel: '查看报价与物料'
  }
}

export interface LibraryNavContext {
  clientId?: string
  projectId?: string
  assetId?: string
  scope?: 'library'
}

function upsertLibraryItems(current: LibraryItem[], incoming: LibraryItem[]): LibraryItem[] {
  const previous = new Map(current.map((item) => [item.id, item]))
  const updates = new Map(incoming.map((item) => [item.id, item]))
  return [
    ...incoming.filter((item) => !previous.has(item.id)).reverse(),
    ...current.map((item) => {
      const updated = updates.get(item.id)
      return updated && updated.updatedAt >= item.updatedAt ? updated : item
    })
  ]
}

interface WorkspaceStore extends Omit<LibraryAPI, 'listLibraryItems'> {
  initialized: boolean
  bootPhase: 'workspace' | 'agents' | 'ready'
  splashVisible: boolean
  splashReplayNonce: number
  onboardingDevMode: boolean
  onboardingOpen: boolean
  isDetectingProviders: boolean
  platform: NodeJS.Platform
  dataDir: string
  clients: ClientProfile[]
  projects: Project[]
  libraryItems: LibraryItem[]
  deletedLibraryIds: ReadonlySet<string>
  settings: AISettings | null
  recentRuns: AgentRunRecord[]
  detections: ProviderDetectionResult[]

  navSection: NavSection
  libraryNavContext: LibraryNavContext | null
  selectedClientId: string | null
  activeProjectId: string | null
  activeStage: ProjectWorkspaceStage
  strategySubView: StrategySubView
  executionSubView: ExecutionSubView

  sidebarCollapsed: boolean
  agentDrawerOpen: boolean
  copilotDraftPrompt: string
  commandPaletteOpen: boolean
  newProjectModalOpen: boolean
  newProjectPreset: Partial<CreateProjectInput> | null

  selectedMindmapNodeId: string | null
  selectedSlideId: string | null

  // Agent-first landing threads
  agentThreads: AgentThread[]
  activeThreadId: string
  agentHistoryDrawerOpen: boolean
  landingDraftPrompt: string

  isAgentRunning: boolean
  activeRunId: string | null
  activeRunMeta: ActiveRunMeta | null
  latestLiveStatus: LiveAgentStatus | null
  liveActivityLog: LiveActivityEntry[]
  taskProgressMinimized: boolean
  liveThinkingBuffer: string
  liveChatStreamText: string
  copilotClearedAt: Record<string, string>
  toasts: ToastItem[]

  bootstrap: () => Promise<void>
  dismissSplash: () => void
  replaySplash: () => void
  completeOnboarding: (
    nextSettings: AISettings,
    destination?: 'agent' | 'sample-project'
  ) => Promise<void>
  reopenOnboarding: (opts?: { replaySplash?: boolean }) => void
  refreshDetections: (opts?: { silent?: boolean }) => Promise<ProviderDetectionResult[]>
  setNavSection: (section: NavSection) => void
  openLibrary: (context?: LibraryNavContext) => void
  consumeLibraryNavContext: () => LibraryNavContext | null
  openClient: (clientId: string | null) => void
  selectProject: (projectId: string, stage?: ProjectWorkspaceStage) => void
  setActiveStage: (stage: ProjectWorkspaceStage) => void
  setStrategySubView: (view: StrategySubView) => void
  setExecutionSubView: (view: ExecutionSubView) => void
  setSidebarCollapsed: (v: boolean) => void
  setAgentDrawerOpen: (v: boolean) => void
  openCopilotWithPrompt: (prompt?: string) => void
  clearCopilotDraftPrompt: () => void
  setCommandPaletteOpen: (v: boolean) => void
  setNewProjectModalOpen: (v: boolean) => void
  openNewProjectModal: (preset?: Partial<CreateProjectInput>) => void
  consumeNewProjectPreset: () => Partial<CreateProjectInput> | null
  setSelectedMindmapNodeId: (id: string | null) => void
  setSelectedSlideId: (id: string | null) => void
  clearCopilotView: (projectId: string) => void

  startNewAgentThread: (opts?: { projectId?: string | null; clientId?: string | null }) => void
  selectAgentThread: (threadId: string) => void
  deleteAgentThread: (threadId: string) => Promise<void>
  setAgentHistoryDrawerOpen: (v: boolean) => void
  updateActiveThreadContext: (patch: {
    projectId?: string | null
    clientId?: string | null
    eventType?: EventType
  }) => void
  openAgentWithProject: (projectId: string | null, draft?: string) => void
  openAgentWithClient: (clientId: string, draft?: string) => void
  consumeLandingDraftPrompt: () => string
  sendLandingAgentMessage: (input: {
    text: string
    files?: PickedBriefFile[]
    forceCapability?: AICapability
  }) => Promise<void>

  saveClient: (client: ClientProfile, opts?: { silent?: boolean }) => Promise<ClientProfile>
  deleteClient: (clientId: string) => Promise<void>
  analyzeClient: (clientId: string, instruction?: string) => Promise<void>
  exportClientMarkdown: (clientId: string) => Promise<void>
  createProject: (input: CreateProjectInput, opts?: { silentNav?: boolean }) => Promise<Project>
  updateProject: (project: Project) => Promise<void>
  replaceProjectState: (project: Project) => void
  deleteProject: (projectId: string) => Promise<void>
  updateSettings: (settings: AISettings, opts?: { silent?: boolean }) => Promise<void>
  setActiveAgentModel: (patch: {
    provider?: AIProviderKind
    model?: string
    effort?: ReasoningEffort
  }) => Promise<void>

  runAgentTask: (input: RunAgentTaskInput) => Promise<void>
  sendCopilotChat: (projectId: string | null, message: string) => Promise<void>
  applyAgentWorkspaceSync: (sync: AgentWorkspaceSync, threadId?: string) => void
  applyNavigationIntent: (nav: AgentNavigationIntent) => void
  setTaskProgressMinimized: (minimized: boolean) => void
  cancelActiveRun: () => Promise<void>
  pushStreamEvent: (evt: AgentStreamEvent) => void

  exportProject: (kind: 'pptx' | 'xlsx' | 'md') => Promise<void>
  notify: (message: string, tone?: ToastItem['tone'], action?: ToastItem['action']) => void
  dismissToast: (id: string) => void
}

function applyLibraryItems(items: LibraryItem[]) {
  if (items.length)
    useWorkspaceStore.setState((state) => ({
      libraryItems: upsertLibraryItems(
        state.libraryItems,
        items.filter(({ id }) => !state.deletedLibraryIds.has(id))
      )
    }))
}

async function applyLibraryItem(result: Promise<LibraryItem>): Promise<LibraryItem> {
  const item = await result
  applyLibraryItems([item])
  return item
}

function dropLibraryLink(project: Project, itemId: string): Project {
  if (!project.references.some((ref) => ref.libraryItemId === itemId)) return project
  return {
    ...project,
    references: project.references.map((ref) =>
      ref.libraryItemId === itemId ? { ...ref, libraryItemId: undefined } : ref
    )
  }
}

function patchLibraryItem(item: LibraryItem): void {
  useWorkspaceStore.setState((state) => {
    if (state.deletedLibraryIds.has(item.id)) return state
    const previous = state.libraryItems.find(({ id }) => id === item.id)
    if (!previous || previous.updatedAt > item.updatedAt) return state
    const removed = new Set(
      previous.linkedProjectIds.filter((id) => !item.linkedProjectIds.includes(id))
    )
    return {
      libraryItems: state.libraryItems.map((entry) => (entry === previous ? item : entry)),
      projects: removed.size
        ? state.projects.map((project) =>
            removed.has(project.id) ? dropLibraryLink(project, item.id) : project
          )
        : state.projects
    }
  })
}

async function applyLibraryPatch(result: Promise<LibraryItem>): Promise<LibraryItem> {
  const item = await result
  patchLibraryItem(item)
  return item
}

function applyProjectAndLibraryItem(project: Project, item: LibraryItem, createsItem = false) {
  useWorkspaceStore.setState((state) => {
    if (state.deletedLibraryIds.has(item.id)) return state
    if (!createsItem && !state.libraryItems.some(({ id }) => id === item.id)) return state
    return {
      projects: state.projects.map((entry) => (entry.id === project.id ? project : entry)),
      libraryItems: upsertLibraryItems(state.libraryItems, [item])
    }
  })
}

const projectWriteResults = new WeakMap<Project, { project?: Project }>()

function resolveProjectWrite(project: Project | undefined): Project | undefined {
  while (project) {
    const outcome = projectWriteResults.get(project)
    if (!outcome) return project
    project = outcome.project
  }
}

const initialThread = createEmptyThread()

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  initialized: false,
  bootPhase: 'workspace',
  splashVisible: true,
  splashReplayNonce: 0,
  onboardingDevMode: false,
  onboardingOpen: false,
  isDetectingProviders: false,
  platform: 'darwin',
  dataDir: '',
  clients: [],
  projects: [],
  libraryItems: [],
  deletedLibraryIds: new Set(),
  settings: null,
  recentRuns: [],
  detections: [],

  navSection: 'agent',
  libraryNavContext: null,
  selectedClientId: null,
  activeProjectId: null,
  activeStage: 'overview',
  strategySubView: 'directions',
  executionSubView: 'budget',

  sidebarCollapsed: false,
  agentDrawerOpen: false,
  copilotDraftPrompt: '',
  commandPaletteOpen: false,
  newProjectModalOpen: false,
  newProjectPreset: null,

  selectedMindmapNodeId: null,
  selectedSlideId: null,

  agentThreads: [initialThread],
  activeThreadId: initialThread.id,
  agentHistoryDrawerOpen: false,
  landingDraftPrompt: '',

  isAgentRunning: false,
  activeRunId: null,
  activeRunMeta: null,
  latestLiveStatus: null,
  liveActivityLog: [],
  taskProgressMinimized: false,
  liveThinkingBuffer: '',
  liveChatStreamText: '',
  copilotClearedAt: {},
  toasts: [],

  bootstrap: async () => {
    const [launchContext, snapshot] = await Promise.all([
      window.aeStudio.getLaunchContext(),
      window.aeStudio.getWorkspaceState()
    ])
    const firstProject = snapshot.projects[0] || null
    const freshThread = createEmptyThread()
    const persistedThreads = (snapshot.agentThreads || []).filter((t) => t.messages.length > 0)
    const shouldOnboard =
      launchContext.onboardingDevMode || !snapshot.settings.onboardingCompleted

    set({
      initialized: true,
      bootPhase: 'agents',
      isDetectingProviders: true,
      platform: launchContext.platform,
      onboardingDevMode: launchContext.onboardingDevMode,
      onboardingOpen: shouldOnboard,
      dataDir: snapshot.dataDir,
      clients: snapshot.clients,
      projects: snapshot.projects,
      libraryItems: snapshot.libraryItems,
      settings: snapshot.settings,
      recentRuns: snapshot.recentRuns,
      agentThreads: [freshThread, ...persistedThreads],
      activeThreadId: freshThread.id,
      activeProjectId: firstProject?.id ?? null,
      activeStage: 'overview',
      navSection: 'agent',
      selectedSlideId: firstProject?.deckSlides[0]?.id ?? null
    })

    try {
      const detections = await window.aeStudio.detectProviders()
      const currentSettings = get().settings || snapshot.settings
      let reconciledSettings = currentSettings

      // Reconcile stale chat routing model/provider against live detected harnesses
      // (only when not actively editing inside onboarding wizard)
      const chatRule = reconciledSettings.routing.agent_chat
      if (chatRule && !get().onboardingOpen) {
        const curDet = detections.find((d) => d.kind === chatRule.primary)
        const fallbackDet =
          detections.find((d) => d.category === 'local-agent' && d.available) ||
          detections.find((d) => d.available)
        const targetDet = curDet?.available ? curDet : fallbackDet
        if (targetDet) {
          const models = targetDet.models || []
          const rawOverride = chatRule.modelOverride || ''
          const suffixMatch = rawOverride.match(
            /\s*\((low|medium|med|high|xhigh|extra\s*high|extra|max|ultra)\)\s*$/i
          )
          const baseOverride = suffixMatch
            ? rawOverride.slice(0, suffixMatch.index).trim()
            : rawOverride
          const rawEffortWord = suffixMatch?.[1]?.toLowerCase()
          const extractedEffort: ReasoningEffort | undefined =
            rawEffortWord === 'med'
              ? 'medium'
              : rawEffortWord === 'extra' || rawEffortWord === 'extra high'
                ? 'xhigh'
                : (rawEffortWord as ReasoningEffort | undefined)

          const matchedModel = models.find(
            (m) =>
              m.id.toLowerCase() === rawOverride.toLowerCase() ||
              m.id.toLowerCase() === baseOverride.toLowerCase() ||
              m.label.toLowerCase() === baseOverride.toLowerCase()
          )
          const nextPrimary = targetDet.kind
          const nextModel = matchedModel?.id || targetDet.defaultModel || models[0]?.id
          const modelEfforts = matchedModel?.efforts
          const candidateEffort = extractedEffort || chatRule.reasoningEffort
          const nextEffort =
            modelEfforts && modelEfforts.length === 0
              ? undefined
              : candidateEffort && (!modelEfforts || modelEfforts.includes(candidateEffort))
                ? candidateEffort
                : matchedModel?.defaultEffort || targetDet.defaultEffort

          if (
            nextPrimary !== chatRule.primary ||
            nextModel !== chatRule.modelOverride ||
            nextEffort !== chatRule.reasoningEffort
          ) {
            reconciledSettings = {
              ...reconciledSettings,
              routing: {
                ...reconciledSettings.routing,
                agent_chat: {
                  ...chatRule,
                  primary: nextPrimary,
                  modelOverride: nextModel,
                  reasoningEffort: nextEffort
                }
              }
            }
          }
        }
      }

      set({
        detections,
        settings: reconciledSettings,
        isDetectingProviders: false,
        bootPhase: 'ready'
      })
    } catch {
      set({
        isDetectingProviders: false,
        bootPhase: 'ready'
      })
    }
  },

  dismissSplash: () => set({ splashVisible: false }),

  replaySplash: () =>
    set((s) => ({
      splashVisible: true,
      splashReplayNonce: s.splashReplayNonce + 1
    })),

  completeOnboarding: async (nextSettings, destination = 'agent') => {
    const finalized: AISettings = {
      ...nextSettings,
      onboardingCompleted: true,
      onboardingCompletedAt: new Date().toISOString()
    }
    const saved = await window.aeStudio.updateSettings(finalized)
    const firstProject = get().projects[0] || null
    set({
      settings: saved,
      onboardingOpen: false,
      ...(destination === 'sample-project' && firstProject
        ? {
            navSection: 'project-workspace' as const,
            activeProjectId: firstProject.id,
            activeStage: 'overview' as const,
            selectedMindmapNodeId: firstProject.mindmap.nodes[0]?.id ?? null,
            selectedSlideId: firstProject.deckSlides[0]?.id ?? null
          }
        : {
            navSection: 'agent' as const
          })
    })
  },

  reopenOnboarding: (opts) =>
    set((s) => ({
      onboardingOpen: true,
      commandPaletteOpen: false,
      newProjectModalOpen: false,
      agentDrawerOpen: false,
      ...(opts?.replaySplash
        ? {
            splashVisible: true,
            splashReplayNonce: s.splashReplayNonce + 1
          }
        : {})
    })),

  refreshDetections: async (opts) => {
    set({ isDetectingProviders: true })
    try {
      const detections = await window.aeStudio.detectProviders()
      set({ detections, isDetectingProviders: false })
      if (!opts?.silent) {
        get().notify('已完成本机 AI Agent 与模型列表刷新', 'info')
      }
      return detections
    } catch (error) {
      set({ isDetectingProviders: false })
      throw error
    }
  },

  setNavSection: (navSection) =>
    set((s) => ({
      navSection,
      selectedClientId: navSection === 'clients' ? null : s.selectedClientId,
      agentDrawerOpen: navSection === 'agent' ? false : s.agentDrawerOpen
    })),

  openLibrary: (context) => set({ navSection: 'library', libraryNavContext: context ?? null }),
  consumeLibraryNavContext: () => {
    const context = get().libraryNavContext
    if (context) set({ libraryNavContext: null })
    return context
  },

  openClient: (selectedClientId) => set({ navSection: 'clients', selectedClientId }),

  selectProject: (projectId, stage) => {
    const proj = get().projects.find((p) => p.id === projectId)
    if (!proj) return
    set({
      navSection: 'project-workspace',
      activeProjectId: projectId,
      activeStage: stage ?? 'overview',
      selectedMindmapNodeId: proj.mindmap.nodes[0]?.id ?? null,
      selectedSlideId: proj.deckSlides[0]?.id ?? null
    })
  },

  setActiveStage: (activeStage) => {
    const { activeProjectId, projects } = get()
    set({ activeStage })
    if (activeStage === 'overview') return
    const proj = projects.find((p) => p.id === activeProjectId)
    if (proj && proj.stage !== activeStage) {
      void get()
        .updateProject({ ...proj, stage: activeStage })
        .catch((error) => {
          const current = get().projects.find(({ id }) => id === proj.id)
          if (get().activeProjectId === proj.id && get().activeStage === activeStage && current) {
            set({ activeStage: current.stage })
          }
          get().notify(error instanceof Error ? error.message : '无法保存项目阶段', 'error')
        })
    }
  },

  setStrategySubView: (strategySubView) => set({ strategySubView }),
  setExecutionSubView: (executionSubView) => set({ executionSubView }),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setAgentDrawerOpen: (agentDrawerOpen) => set({ agentDrawerOpen }),
  openCopilotWithPrompt: (prompt) =>
    set({ agentDrawerOpen: true, copilotDraftPrompt: prompt ?? '' }),
  clearCopilotDraftPrompt: () => set({ copilotDraftPrompt: '' }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setNewProjectModalOpen: (newProjectModalOpen) =>
    set((s) => ({
      newProjectModalOpen,
      newProjectPreset: newProjectModalOpen ? s.newProjectPreset : null
    })),
  openNewProjectModal: (preset) =>
    set({ newProjectModalOpen: true, newProjectPreset: preset ?? null }),
  consumeNewProjectPreset: () => {
    const preset = get().newProjectPreset
    if (preset) set({ newProjectPreset: null })
    return preset
  },
  setSelectedMindmapNodeId: (selectedMindmapNodeId) => set({ selectedMindmapNodeId }),
  setSelectedSlideId: (selectedSlideId) => set({ selectedSlideId }),
  clearCopilotView: (projectId) =>
    set((s) => ({
      copilotClearedAt: { ...s.copilotClearedAt, [projectId]: new Date().toISOString() }
    })),

  startNewAgentThread: (opts) => {
    const state = get()
    const current = state.agentThreads.find((t) => t.id === state.activeThreadId)
    if (
      current &&
      current.messages.length === 0 &&
      (opts?.projectId === undefined || current.projectId === opts.projectId)
    ) {
      set({ navSection: 'agent', agentDrawerOpen: false, agentHistoryDrawerOpen: false })
      return
    }
    const fresh = createEmptyThread({
      projectId: opts?.projectId ?? null,
      clientId: opts?.clientId ?? null
    })
    set((s) => ({
      agentThreads: [fresh, ...s.agentThreads.filter((t) => t.messages.length > 0)].slice(0, 50),
      activeThreadId: fresh.id,
      navSection: 'agent',
      agentDrawerOpen: false,
      agentHistoryDrawerOpen: false
    }))
  },

  selectAgentThread: (threadId) => {
    set({
      activeThreadId: threadId,
      navSection: 'agent',
      agentDrawerOpen: false,
      agentHistoryDrawerOpen: false
    })
  },

  deleteAgentThread: async (threadId) => {
    await window.aeStudio.deleteAgentThread(threadId)
    set((s) => {
      const remaining = s.agentThreads.filter((t) => t.id !== threadId)
      if (remaining.length === 0) {
        const fresh = createEmptyThread()
        return { agentThreads: [fresh], activeThreadId: fresh.id }
      }
      const nextActive =
        s.activeThreadId === threadId ? remaining[0].id : s.activeThreadId
      return { agentThreads: remaining, activeThreadId: nextActive }
    })
  },

  setAgentHistoryDrawerOpen: (agentHistoryDrawerOpen) => set({ agentHistoryDrawerOpen }),

  updateActiveThreadContext: (patch) => {
    set((s) => ({
      agentThreads: s.agentThreads.map((t) =>
        t.id === s.activeThreadId ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t
      )
    }))
  },

  openAgentWithProject: (projectId, draft) => {
    const state = get()
    const current = state.agentThreads.find((t) => t.id === state.activeThreadId)
    if (current && current.messages.length === 0) {
      set((s) => ({
        navSection: 'agent',
        agentDrawerOpen: false,
        landingDraftPrompt: draft ?? s.landingDraftPrompt,
        agentThreads: s.agentThreads.map((t) =>
          t.id === current.id ? { ...t, projectId, updatedAt: new Date().toISOString() } : t
        )
      }))
      return
    }
    const fresh = createEmptyThread({ projectId })
    set((s) => ({
      navSection: 'agent',
      agentDrawerOpen: false,
      landingDraftPrompt: draft ?? s.landingDraftPrompt,
      agentThreads: [fresh, ...s.agentThreads].slice(0, 20),
      activeThreadId: fresh.id
    }))
  },

  openAgentWithClient: (clientId, draft) => {
    const state = get()
    const current = state.agentThreads.find((t) => t.id === state.activeThreadId)
    if (current && current.messages.length === 0) {
      set((s) => ({
        navSection: 'agent',
        agentDrawerOpen: false,
        landingDraftPrompt: draft ?? s.landingDraftPrompt,
        agentThreads: s.agentThreads.map((t) =>
          t.id === current.id
            ? { ...t, projectId: null, clientId, updatedAt: new Date().toISOString() }
            : t
        )
      }))
      return
    }
    const fresh = createEmptyThread({ projectId: null, clientId })
    set((s) => ({
      navSection: 'agent',
      agentDrawerOpen: false,
      landingDraftPrompt: draft ?? s.landingDraftPrompt,
      agentThreads: [fresh, ...s.agentThreads].slice(0, 20),
      activeThreadId: fresh.id
    }))
  },

  consumeLandingDraftPrompt: () => {
    const val = get().landingDraftPrompt
    if (val) set({ landingDraftPrompt: '' })
    return val
  },

  sendLandingAgentMessage: async ({ text, files = [], forceCapability }) => {
    const trimmed = text.trim()
    if (!trimmed && files.length === 0) return
    if (get().isAgentRunning) return

    const threadId = get().activeThreadId
    const thread = get().agentThreads.find((t) => t.id === threadId)
    if (!thread) return

    const now = new Date().toISOString()
    const userDisplay = trimmed || `已导入 ${files.map((f) => f.name).join('、')}`
    const userMsg: AgentChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: userDisplay,
      attachments: files.map((f) => f.name),
      createdAt: now
    }

    const appendMessage = (msg: AgentChatMessage, nextProjectId?: string | null): void => {
      let persisted: AgentThread | null = null
      set((s) => ({
        agentThreads: s.agentThreads.map((t) => {
          if (t.id !== threadId) return t
          const title =
            t.messages.length === 0
              ? userDisplay.replace(/\s+/g, ' ').slice(0, 24)
              : t.title
          const updated: AgentThread = {
            ...t,
            title,
            projectId: nextProjectId !== undefined ? nextProjectId : t.projectId,
            messages: [...t.messages, msg],
            updatedAt: new Date().toISOString()
          }
          persisted = updated
          return updated
        })
      }))
      if (persisted) {
        void window.aeStudio.saveAgentThread(persisted).catch(() => undefined)
      }
    }

    appendMessage(userMsg)

    const slashMatch = trimmed.match(/^\/(brief|strategy|execution)\b\s*([\s\S]*)$/i)
    const slashCap: AICapability | undefined =
      slashMatch?.[1]?.toLowerCase() === 'brief'
        ? 'brief_decode'
        : slashMatch?.[1]?.toLowerCase() === 'strategy'
          ? 'strategy_research'
          : slashMatch?.[1]?.toLowerCase() === 'execution'
            ? 'execution_plan'
            : undefined
    const effectiveCap = forceCapability ?? slashCap
    const cleanInstruction = slashMatch ? slashMatch[2].trim() : trimmed

    let targetProjectId = thread.projectId
    let createdNewProject = false

    try {
      // Path A: Auto-create project from Brief text or dropped files when no project is bound
      if (
        !targetProjectId &&
        shouldAutoCreateProjectFromMessage(trimmed, files, effectiveCap)
      ) {
        const seed = inferProjectSeedFromInput(
          cleanInstruction,
          files,
          thread.eventType,
          thread.clientId || get().clients[0]?.id || ''
        )
        const created = await get().createProject(seed, { silentNav: true })
        targetProjectId = created.id
        createdNewProject = true
        set((s) => ({
          agentThreads: s.agentThreads.map((t) =>
            t.id === threadId ? { ...t, projectId: created.id, title: created.name } : t
          )
        }))
      }

      // Attach any dropped/picked files into the target project's brief/ directory
      if (targetProjectId && files.length > 0) {
        for (const f of files) {
          const res = await window.aeStudio.importBriefByPath(targetProjectId, f.path)
          if (!res.canceled && res.fileName) {
            const latestProj = get().projects.find((p) => p.id === targetProjectId)
            if (latestProj) {
              const mergedText = [latestProj.brief.rawText.trim(), res.extractedText]
                .filter(Boolean)
                .join('\n\n')
              await get().updateProject({
                ...latestProj,
                brief: {
                  ...latestProj.brief,
                  rawText: mergedText,
                  attachments: [
                    ...latestProj.brief.attachments,
                    {
                      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      name: res.fileName,
                      path: res.filePath || '',
                      ext: f.ext,
                      addedAt: new Date().toISOString()
                    }
                  ]
                }
              })
            }
          }
        }
      }

      // Path B: Run structured stage capability (auto brief_decode for new project, or explicit command)
      const capToRun: AICapability | undefined = createdNewProject
        ? 'brief_decode'
        : targetProjectId && effectiveCap
          ? effectiveCap
          : targetProjectId && files.length > 0
            ? 'brief_decode'
            : undefined

      if (targetProjectId && capToRun) {
        const startedAt = new Date().toISOString()
        const title = getCapabilityActionLabel(capToRun)
        set({
          isAgentRunning: true,
          activeRunMeta: {
            projectId: targetProjectId,
            capability: capToRun,
            title,
            instruction: cleanInstruction || undefined,
            startedAt,
            source: 'landing'
          },
          latestLiveStatus: {
            phase: 'status',
            text: createdNewProject
              ? '已自动建项，正在拆解 Brief 与缺口…'
              : `正在执行「${title}」…`,
            updatedAt: startedAt
          },
          liveActivityLog: [],
          taskProgressMinimized: false,
          liveThinkingBuffer: '',
          liveChatStreamText: ''
        })

        const chatRule = get().settings?.routing.agent_chat
        const { run, project } = await window.aeStudio.runAgentTask({
          projectId: targetProjectId,
          capability: capToRun,
          instruction: createdNewProject ? undefined : cleanInstruction || undefined,
          providerOverride: chatRule?.primary,
          modelOverride: chatRule?.modelOverride,
          reasoningEffort: chatRule?.reasoningEffort
        })

        set((s) => ({
          isAgentRunning: false,
          activeRunId: null,
          activeRunMeta: null,
          latestLiveStatus: null,
          liveActivityLog: [],
          taskProgressMinimized: false,
          liveThinkingBuffer: '',
          liveChatStreamText: '',
          activeProjectId: project.id,
          projects: s.projects.map((p) => (p.id === project.id ? project : p)),
          recentRuns: [run, ...s.recentRuns.filter((r) => r.id !== run.id)].slice(0, 30)
        }))

        const artifact = buildArtifactForCapability(project, capToRun)
        const nextAction: AgentChatSuggestedAction[] =
          capToRun === 'brief_decode'
            ? [
                {
                  label: '直接生成 3 套策略',
                  kind: 'run_capability',
                  capability: 'strategy_research',
                  projectId: project.id
                }
              ]
            : capToRun === 'strategy_research'
              ? [
                  {
                    label: '继续拆解报价与物料',
                    kind: 'run_capability',
                    capability: 'execution_plan',
                    projectId: project.id
                  }
                ]
              : []

        const summaryBody = createdNewProject
          ? `已为你创建项目 **${project.name}**，并完成首轮 Brief 拆解。${project.brief.decoded?.summary ? `\n\n${project.brief.decoded.summary}` : ''}`
          : (run.summary || '已完成任务并同步至工作台。').replace(/[（(]引擎：[^）)]+[）)]/g, '').trim()

        appendMessage(
          {
            id: `msg-a-${Date.now()}`,
            role: 'assistant',
            content: summaryBody,
            createdAt: new Date().toISOString(),
            providerUsed: run.providerUsed,
            artifact,
            suggestedActions: nextAction
          },
          project.id
        )
        return
      }

      // Path C: Conversational Agent Chat (with or without a bound project)
      const startedAt = new Date().toISOString()
      set({
        isAgentRunning: true,
        activeRunMeta: {
          projectId: targetProjectId,
          capability: 'agent_chat',
          title: 'Agent 对话',
          instruction: trimmed,
          startedAt,
          source: 'landing'
        },
        latestLiveStatus: {
          phase: 'status',
          text: '正在思考并检索本地上下文…',
          updatedAt: startedAt
        },
        liveActivityLog: [],
        taskProgressMinimized: false,
        liveThinkingBuffer: '',
        liveChatStreamText: ''
      })

      const history = thread.messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content
      }))

      const chatRule = get().settings?.routing.agent_chat
      const currentStage = get().activeStage
      const res = await window.aeStudio.sendAgentChat({
        message: trimmed,
        projectId: targetProjectId || undefined,
        clientId: thread.clientId || undefined,
        activeStage: currentStage === 'overview' ? undefined : currentStage,
        activeView: get().navSection,
        history,
        providerOverride: chatRule?.primary,
        modelOverride: chatRule?.modelOverride,
        reasoningEffort: chatRule?.reasoningEffort
      })

      set({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveActivityLog: [],
        taskProgressMinimized: false,
        liveThinkingBuffer: '',
        liveChatStreamText: ''
      })

      if (res.workspaceSync) {
        get().applyAgentWorkspaceSync(res.workspaceSync, threadId)
      }

      const resolvedBoundProjectId =
        res.workspaceSync?.boundProjectId !== undefined
          ? res.workspaceSync.boundProjectId
          : undefined

      appendMessage(
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          createdAt: new Date().toISOString(),
          providerUsed: res.providerUsed,
          toolCalls: res.toolCalls,
          artifact: res.artifact,
          suggestedActions: res.suggestedActions
        },
        resolvedBoundProjectId
      )

      if (res.navigation) {
        get().applyNavigationIntent(res.navigation)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Agent 执行失败'
      set({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveActivityLog: [],
        taskProgressMinimized: false,
        liveThinkingBuffer: '',
        liveChatStreamText: ''
      })
      appendMessage({
        id: `msg-e-${Date.now()}`,
        role: 'assistant',
        content: message,
        createdAt: new Date().toISOString(),
        isError: true
      })
    }
  },

  saveClient: async (client, opts) => {
    const saved = await window.aeStudio.saveClient(client)
    set((s) => {
      const exists = s.clients.some((c) => c.id === saved.id)
      return {
        clients: exists
          ? s.clients.map((c) => (c.id === saved.id ? saved : c))
          : [saved, ...s.clients]
      }
    })
    if (!opts?.silent) {
      get().notify(`客户「${saved.name}」已保存`, 'success')
    }
    return saved
  },

  deleteClient: async (clientId) => {
    await window.aeStudio.deleteClient(clientId)
    set((state) => ({
      clients: state.clients.filter((client) => client.id !== clientId),
      selectedClientId: state.selectedClientId === clientId ? null : state.selectedClientId,
      projects: state.projects.map((project) =>
        project.clientId === clientId ? { ...project, clientId: '' } : project
      ),
      libraryItems: state.libraryItems.map((item) =>
        item.linkedClientIds.includes(clientId)
          ? {
              ...item,
              linkedClientIds: item.linkedClientIds.filter((id) => id !== clientId)
            }
          : item
      )
    }))
    get().notify('客户档案已删除', 'info')
  },

  analyzeClient: async (clientId, instruction) => {
    if (get().isAgentRunning) return
    const startedAt = new Date().toISOString()
    set({
      isAgentRunning: true,
      activeRunMeta: {
        projectId: null,
        clientId,
        capability: 'strategy_research',
        title: '客户全局品牌洞察',
        instruction: instruction?.trim() || undefined,
        startedAt,
        source: 'client'
      },
      latestLiveStatus: {
        phase: 'status',
        text: '正在汇总客户档案、过往案例与参考资产…',
        updatedAt: startedAt
      },
      liveThinkingBuffer: '',
      liveChatStreamText: ''
    })
    try {
      const chatRule = get().settings?.routing.agent_chat
      const res = await window.aeStudio.analyzeClient({
        clientId,
        instruction: instruction?.trim() || undefined,
        providerOverride: chatRule?.primary,
        modelOverride: chatRule?.modelOverride,
        reasoningEffort: chatRule?.reasoningEffort
      })
      set((s) => ({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveThinkingBuffer: '',
        liveChatStreamText: '',
        clients: s.clients.map((c) => (c.id === res.client.id ? res.client : c))
      }))
      get().notify(`已完成「${res.client.name}」全局品牌洞察分析`, 'success')
    } catch (err) {
      const message = err instanceof Error ? err.message : '客户全局分析失败'
      set({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveThinkingBuffer: '',
        liveChatStreamText: ''
      })
      get().notify(message, 'error')
    }
  },

  exportClientMarkdown: async (clientId) => {
    const result = await window.aeStudio.exportClientMarkdown(clientId)
    if (result.canceled) return
    if (result.success) {
      get().notify(`已导出客户档案：${result.filePath}`, 'success')
    } else {
      get().notify(result.error || '导出客户档案失败', 'error')
    }
  },

  createProject: async (input, opts) => {
    const created = await window.aeStudio.createProject(input)
    set((s) => ({
      projects: [created, ...s.projects],
      activeProjectId: created.id,
      activeStage: 'overview',
      navSection: opts?.silentNav ? s.navSection : 'project-workspace',
      newProjectModalOpen: false
    }))
    if (!opts?.silentNav) {
      get().notify(`已新建项目「${created.name}」`, 'success')
    }
    return created
  },

  updateProject: async (project) => {
    const previous = get().projects.find(({ id }) => id === project.id)
    const pending = { ...project }
    set((s) => ({
      projects: s.projects.map((p) => (p.id === project.id ? pending : p))
    }))
    try {
      const saved = await window.aeStudio.updateProject(pending)
      projectWriteResults.set(pending, { project: saved })
      const links = new Set(saved.references.map((ref) => ref.libraryItemId))
      const removed = new Set(
        previous?.references.flatMap(({ libraryItemId }) =>
          libraryItemId && !links.has(libraryItemId) ? [libraryItemId] : []
        )
      )
      set((s) => {
        const displayed = s.projects.find(({ id }) => id === saved.id)
        if (!displayed) return s
        const current = displayed === pending ? saved : displayed
        const currentLinks = new Set(current.references.map((ref) => ref.libraryItemId))
        return {
          projects: s.projects.map((p) => (p === pending ? saved : p)),
          libraryItems: s.libraryItems.map((item) =>
            removed.has(item.id) && !currentLinks.has(item.id)
              ? { ...item, linkedProjectIds: item.linkedProjectIds.filter((id) => id !== saved.id) }
              : item
          )
        }
      })
    } catch (error) {
      projectWriteResults.set(pending, { project: previous })
      const rollback = resolveProjectWrite(previous)
      if (rollback) set((s) => ({ projects: s.projects.map((p) => (p === pending ? rollback : p)) }))
      throw error
    }
  },

  replaceProjectState: (project) => {
    set((s) => ({
      projects: s.projects.map((p) => (p.id === project.id ? project : p))
    }))
  },

  deleteProject: async (projectId) => {
    await window.aeStudio.deleteProject(projectId)
    set((s) => {
      const remaining = s.projects.filter((p) => p.id !== projectId)
      const deletingActive = s.activeProjectId === projectId
      const nextActive = deletingActive ? remaining[0]?.id ?? null : s.activeProjectId
      return {
        projects: remaining,
        libraryItems: s.libraryItems.map((item) =>
          item.linkedProjectIds.includes(projectId)
            ? { ...item, linkedProjectIds: item.linkedProjectIds.filter((id) => id !== projectId) }
            : item
        ),
        agentThreads: s.agentThreads.map((t) =>
          t.projectId === projectId ? { ...t, projectId: null } : t
        ),
        activeProjectId: nextActive,
        ...(deletingActive
          ? {
              activeStage: 'overview' as const,
              selectedMindmapNodeId: remaining[0]?.mindmap.nodes[0]?.id ?? null,
              selectedSlideId: remaining[0]?.deckSlides[0]?.id ?? null
            }
          : {}),
        navSection:
          s.navSection === 'project-workspace' && !nextActive ? 'projects' : s.navSection
      }
    })
    get().notify('项目已删除', 'info')
  },

  saveLibraryItem: (input) =>
    input.id
      ? applyLibraryPatch(window.aeStudio.saveLibraryItem(input))
      : applyLibraryItem(window.aeStudio.saveLibraryItem(input)),

  deleteLibraryItem: async (itemId) => {
    const result = await window.aeStudio.deleteLibraryItem(itemId)
    if (result.ok) {
      set((state) => ({
        deletedLibraryIds: new Set([...state.deletedLibraryIds, itemId]),
        libraryItems: state.libraryItems.filter((item) => item.id !== itemId),
        projects: state.projects.map((project) => dropLibraryLink(project, itemId))
      }))
    }
    return result
  },

  addLibraryThought: (itemId, content) =>
    applyLibraryPatch(window.aeStudio.addLibraryThought(itemId, content)),
  updateLibraryThought: (itemId, thoughtId, content) =>
    applyLibraryPatch(window.aeStudio.updateLibraryThought(itemId, thoughtId, content)),
  deleteLibraryThought: (itemId, thoughtId) =>
    applyLibraryPatch(window.aeStudio.deleteLibraryThought(itemId, thoughtId)),
  previewLibraryUrl: (url) => window.aeStudio.previewLibraryUrl(url),

  createLibraryItemFromUrl: async (input) => {
    const result = await window.aeStudio.createLibraryItemFromUrl(input)
    applyLibraryItems([result.item])
    return result
  },
  refetchLibraryItemUrl: async (itemId, overwriteText) => {
    const result = await window.aeStudio.refetchLibraryItemUrl(itemId, overwriteText)
    patchLibraryItem(result.item)
    return result
  },

  importLibraryFilesDialog: async (defaults) => {
    const result = await window.aeStudio.importLibraryFilesDialog(defaults)
    applyLibraryItems(result.imported)
    return result
  },
  importLibraryFilePaths: async (paths, defaults) => {
    const result = await window.aeStudio.importLibraryFilePaths(paths, defaults)
    applyLibraryItems(result.imported)
    return result
  },
  importLibraryClipboardImage: (input) =>
    applyLibraryItem(window.aeStudio.importLibraryClipboardImage(input)),

  setLibraryItemCoverDialog: async (itemId) => {
    const result = await window.aeStudio.setLibraryItemCoverDialog(itemId)
    if (!result.canceled) patchLibraryItem(result.item)
    return result
  },
  setLibraryItemCoverBytes: (input) =>
    applyLibraryPatch(window.aeStudio.setLibraryItemCoverBytes(input)),
  openLibraryItemFile: (itemId, target) => window.aeStudio.openLibraryItemFile(itemId, target),
  revealLibraryItemFile: (itemId, target) => window.aeStudio.revealLibraryItemFile(itemId, target),
  openLibraryFolder: () => window.aeStudio.openLibraryFolder(),

  promoteReferenceToLibrary: async (input) => {
    const result = await window.aeStudio.promoteReferenceToLibrary(input)
    applyProjectAndLibraryItem(result.project, result.item, true)
    return result
  },
  addLibraryItemToProject: async (input) => {
    const result = await window.aeStudio.addLibraryItemToProject(input)
    applyProjectAndLibraryItem(result.project, result.item)
    return result
  },

  updateSettings: async (settings, opts) => {
    const saved = await window.aeStudio.updateSettings(settings)
    set({ settings: saved })
    if (!opts?.silent) {
      get().notify('设置已保存', 'success')
    }
  },

  setActiveAgentModel: async (patch) => {
    const current = get().settings
    if (!current) return
    const prevRule = current.routing.agent_chat || {
      capability: 'agent_chat' as const,
      primary: 'local-antigravity' as AIProviderKind,
      fallback: 'local-codex' as AIProviderKind
    }
    const nextProvider = patch.provider ?? prevRule.primary
    const nextSettings: AISettings = {
      ...current,
      providers:
        patch.provider && current.providers[patch.provider]
          ? {
              ...current.providers,
              [patch.provider]: {
                ...current.providers[patch.provider],
                enabled: true
              }
            }
          : current.providers,
      routing: {
        ...current.routing,
        agent_chat: {
          ...prevRule,
          primary: nextProvider,
          modelOverride: patch.model !== undefined ? patch.model : prevRule.modelOverride,
          reasoningEffort:
            patch.effort !== undefined ? patch.effort : prevRule.reasoningEffort
        }
      }
    }
    set({ settings: nextSettings })
    try {
      const saved = await window.aeStudio.updateSettings(nextSettings)
      set({ settings: saved })
    } catch {
      // keep local state if disk write fails transiently
    }
  },

  setTaskProgressMinimized: (taskProgressMinimized) => set({ taskProgressMinimized }),

  runAgentTask: async (input) => {
    const startedAt = new Date().toISOString()
    const title = getCapabilityActionLabel(input.capability)
    const initialStatusText = '正在准备项目上下文与 Agent 通道…'
    set({
      isAgentRunning: true,
      activeRunMeta: {
        projectId: input.projectId,
        capability: input.capability,
        title,
        instruction: input.instruction?.trim() || undefined,
        startedAt,
        source: 'workspace'
      },
      latestLiveStatus: {
        phase: 'status',
        text: initialStatusText,
        updatedAt: startedAt
      },
      liveActivityLog: [
        {
          id: `act-init-${Date.now()}`,
          phase: 'status',
          text: initialStatusText,
          done: false,
          timestamp: startedAt
        }
      ],
      taskProgressMinimized: false,
      liveThinkingBuffer: '',
      liveChatStreamText: ''
    })
    try {
      const { run, project } = await window.aeStudio.runAgentTask(input)
      const wasMinimized = get().taskProgressMinimized
      const targetStage: ProjectStage =
        input.capability === 'brief_decode'
          ? 'brief'
          : input.capability === 'execution_plan'
            ? 'execution'
            : 'strategy'
      const userIsElsewhere =
        get().navSection !== 'project-workspace' ||
        get().activeProjectId !== project.id ||
        get().activeStage !== targetStage

      set((s) => ({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveActivityLog: [],
        taskProgressMinimized: false,
        liveThinkingBuffer: '',
        liveChatStreamText: '',
        projects: s.projects.map((p) => (p.id === project.id ? project : p)),
        recentRuns: [run, ...s.recentRuns.filter((r) => r.id !== run.id)].slice(0, 30),
        activeStage:
          s.activeProjectId === project.id &&
          s.navSection === 'project-workspace' &&
          (input.capability === 'strategy_research' || input.capability === 'execution_plan')
            ? project.stage
            : s.activeStage,
        selectedSlideId:
          s.activeProjectId === project.id
            ? project.deckSlides[0]?.id ?? s.selectedSlideId
            : s.selectedSlideId
      }))

      if (wasMinimized && userIsElsewhere) {
        get().notify(`「${project.name}」${title}已完成`, 'success', {
          label: '立即查看',
          onClick: () => get().selectProject(project.id, targetStage)
        })
      } else {
        get().notify(run.summary || 'AI 任务执行完成', 'success')
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI 任务执行失败'
      const failedRecord: AgentRunRecord = {
        id: get().activeRunId || `run-err-${Date.now()}`,
        projectId: input.projectId,
        capability: input.capability,
        providerUsed: 'builtin-demo',
        title,
        instruction: input.instruction?.trim() || undefined,
        status: message.includes('中止') ? 'cancelled' : 'failed',
        startedAt,
        completedAt: new Date().toISOString(),
        events: [],
        errorMessage: message
      }
      set((s) => ({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveActivityLog: [],
        taskProgressMinimized: false,
        liveThinkingBuffer: '',
        liveChatStreamText: '',
        recentRuns: [failedRecord, ...s.recentRuns.filter((r) => r.id !== failedRecord.id)].slice(
          0,
          30
        )
      }))
      get().notify(message, 'error')
    }
  },

  applyAgentWorkspaceSync: (sync, threadId) => {
    set((s) => {
      const projectIds = new Set(sync.projects.map((p) => p.id))
      const clientIds = new Set(sync.clients.map((c) => c.id))
      const libraryIds = new Set(sync.libraryItems.map((i) => i.id))

      const nextActiveProjectId =
        sync.boundProjectId && projectIds.has(sync.boundProjectId)
          ? sync.boundProjectId
          : s.activeProjectId && projectIds.has(s.activeProjectId)
            ? s.activeProjectId
            : sync.projects[0]?.id ?? null

      const nextSelectedClientId =
        s.selectedClientId && clientIds.has(s.selectedClientId) ? s.selectedClientId : null

      const nextThreads = s.agentThreads.map((t) => {
        const cleanedProjId = t.projectId && projectIds.has(t.projectId) ? t.projectId : null
        const cleanedClientId = t.clientId && clientIds.has(t.clientId) ? t.clientId : null
        if (threadId && t.id === threadId) {
          return {
            ...t,
            projectId:
              sync.boundProjectId !== undefined
                ? sync.boundProjectId && projectIds.has(sync.boundProjectId)
                  ? sync.boundProjectId
                  : null
                : cleanedProjId,
            clientId:
              sync.boundClientId !== undefined
                ? sync.boundClientId && clientIds.has(sync.boundClientId)
                  ? sync.boundClientId
                  : null
                : cleanedClientId
          }
        }
        if (cleanedProjId !== t.projectId || cleanedClientId !== t.clientId) {
          return { ...t, projectId: cleanedProjId, clientId: cleanedClientId }
        }
        return t
      })

      const nextDeletedLibraryIds = new Set(
        [...s.deletedLibraryIds].filter((id) => !libraryIds.has(id))
      )

      const nextActiveProject = sync.projects.find((p) => p.id === nextActiveProjectId) || null
      return {
        clients: sync.clients,
        projects: sync.projects,
        libraryItems: sync.libraryItems,
        deletedLibraryIds: nextDeletedLibraryIds,
        activeProjectId: nextActiveProjectId,
        selectedClientId: nextSelectedClientId,
        agentThreads: nextThreads,
        navSection:
          s.navSection === 'project-workspace' && !nextActiveProject ? 'projects' : s.navSection
      }
    })
  },

  applyNavigationIntent: (nav) => {
    const state = get()
    if (nav.section === 'project-workspace') {
      const targetId = nav.projectId || state.activeProjectId
      if (targetId && state.projects.some((p) => p.id === targetId)) {
        state.selectProject(targetId, nav.stage)
        if (nav.strategySubView) state.setStrategySubView(nav.strategySubView)
        if (nav.executionSubView) state.setExecutionSubView(nav.executionSubView)
      } else {
        state.setNavSection('projects')
      }
      return
    }
    if (nav.section === 'clients') {
      state.openClient(nav.clientId ?? null)
      return
    }
    if (nav.section === 'library') {
      state.openLibrary(
        nav.libraryAssetId ? { assetId: nav.libraryAssetId, scope: 'library' } : { scope: 'library' }
      )
      return
    }
    state.setNavSection(nav.section)
  },

  sendCopilotChat: async (projectId, message) => {
    const startedAt = new Date().toISOString()
    const runScopeId = projectId || '__global__'
    const recentChatHistory = get()
      .recentRuns.filter((r) => r.projectId === runScopeId && r.capability === 'agent_chat' && r.status === 'completed')
      .slice(0, 4)
      .reverse()
      .flatMap((r) => [
        ...(r.instruction ? [{ role: 'user' as const, content: r.instruction }] : []),
        ...(r.summary ? [{ role: 'assistant' as const, content: r.summary }] : [])
      ])

    set({
      isAgentRunning: true,
      activeRunMeta: {
        projectId,
        capability: 'agent_chat',
        title: 'Agent 对话执行',
        instruction: message,
        startedAt,
        source: 'workspace'
      },
      latestLiveStatus: {
        phase: 'status',
        text: '正在读取当前上下文并规划操作…',
        updatedAt: startedAt
      },
      liveThinkingBuffer: '',
      liveChatStreamText: ''
    })
    try {
      const chatRule = get().settings?.routing.agent_chat
      const currentStage = get().activeStage
      const res = await window.aeStudio.sendAgentChat({
        message,
        projectId: projectId || undefined,
        clientId: get().selectedClientId || undefined,
        activeStage: currentStage === 'overview' ? undefined : currentStage,
        activeView: get().navSection,
        history: recentChatHistory,
        providerOverride: chatRule?.primary,
        modelOverride: chatRule?.modelOverride,
        reasoningEffort: chatRule?.reasoningEffort
      })

      if (res.workspaceSync) {
        get().applyAgentWorkspaceSync(res.workspaceSync)
      }

      const record: AgentRunRecord = {
        id: res.runId,
        projectId: runScopeId,
        capability: 'agent_chat',
        providerUsed: res.providerUsed,
        title: 'Agent 对话执行',
        instruction: message,
        status: 'completed',
        startedAt,
        completedAt: new Date().toISOString(),
        events: [],
        toolCalls: res.toolCalls,
        summary: res.reply
      }
      set((s) => ({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveThinkingBuffer: '',
        liveChatStreamText: '',
        recentRuns: [record, ...s.recentRuns.filter((r) => r.id !== record.id)].slice(0, 30)
      }))

      if (res.navigation) {
        get().applyNavigationIntent(res.navigation)
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : '对话失败'
      const record: AgentRunRecord = {
        id: get().activeRunId || `chat-err-${Date.now()}`,
        projectId: runScopeId,
        capability: 'agent_chat',
        providerUsed: 'builtin-demo',
        title: 'Agent 对话执行',
        instruction: message,
        status: errorMessage.includes('中止') ? 'cancelled' : 'failed',
        startedAt,
        completedAt: new Date().toISOString(),
        events: [],
        errorMessage
      }
      set((s) => ({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveThinkingBuffer: '',
        liveChatStreamText: '',
        recentRuns: [record, ...s.recentRuns.filter((r) => r.id !== record.id)].slice(0, 30)
      }))
    }
  },

  cancelActiveRun: async () => {
    const runId = get().activeRunId
    if (runId) {
      await window.aeStudio.cancelAgentRun(runId)
    }
    set({
      isAgentRunning: false,
      activeRunId: null,
      activeRunMeta: null,
      latestLiveStatus: null,
      liveActivityLog: [],
      taskProgressMinimized: false,
      liveThinkingBuffer: '',
      liveChatStreamText: ''
    })
    get().notify('已中止当前任务', 'info')
  },

  pushStreamEvent: (evt) => {
    set((s) => {
      if (!s.isAgentRunning) return s
      const activeRunId = evt.runId
      const markPrevDone = (entries: LiveActivityEntry[]): LiveActivityEntry[] =>
        entries.map((e, idx) => (idx === entries.length - 1 ? { ...e, done: true } : e))

      if (evt.type === 'status') {
        const last = s.liveActivityLog[s.liveActivityLog.length - 1]
        const nextLog =
          last && last.phase === 'status' && last.text === evt.message
            ? s.liveActivityLog
            : [
                ...markPrevDone(s.liveActivityLog),
                {
                  id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  phase: 'status' as const,
                  text: evt.message,
                  done: false,
                  timestamp: evt.timestamp
                }
              ].slice(-40)
        return {
          activeRunId,
          liveThinkingBuffer: '',
          liveActivityLog: nextLog,
          latestLiveStatus: { phase: 'status', text: evt.message, updatedAt: evt.timestamp }
        }
      }
      if (evt.type === 'tool_call') {
        const text = evt.summary || `调用 ${evt.toolName}…`
        const nextLog: LiveActivityEntry[] = [
          ...markPrevDone(s.liveActivityLog),
          {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            phase: 'tool' as const,
            toolName: evt.toolName,
            text,
            done: false,
            timestamp: evt.timestamp
          }
        ].slice(-40)
        return {
          activeRunId,
          liveThinkingBuffer: '',
          liveActivityLog: nextLog,
          latestLiveStatus: {
            phase: 'tool',
            text,
            updatedAt: evt.timestamp
          }
        }
      }
      if (evt.type === 'tool_result') {
        const idx = [...s.liveActivityLog]
          .reverse()
          .findIndex((e) => e.phase === 'tool' && e.toolName === evt.toolName && !e.done)
        let nextLog: LiveActivityEntry[]
        if (idx >= 0) {
          const targetIdx = s.liveActivityLog.length - 1 - idx
          nextLog = s.liveActivityLog.map((e, i) =>
            i === targetIdx ? { ...e, text: evt.summary, done: true, timestamp: evt.timestamp } : e
          )
        } else {
          nextLog = [
            ...markPrevDone(s.liveActivityLog),
            {
              id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              phase: 'tool' as const,
              toolName: evt.toolName,
              text: evt.summary,
              done: true,
              timestamp: evt.timestamp
            }
          ].slice(-40)
        }
        return {
          activeRunId,
          liveActivityLog: nextLog,
          latestLiveStatus: { phase: 'tool', text: evt.summary, updatedAt: evt.timestamp }
        }
      }
      if (evt.type === 'thinking') {
        const nextBuf = `${s.liveThinkingBuffer}${evt.delta}`.slice(-800)
        const latestLine = extractLatestThinkingLine(nextBuf)
        const last = s.liveActivityLog[s.liveActivityLog.length - 1]
        const nextLog: LiveActivityEntry[] =
          last && last.phase === 'thinking'
            ? s.liveActivityLog.map((e, i) =>
                i === s.liveActivityLog.length - 1
                  ? { ...e, text: latestLine, timestamp: evt.timestamp }
                  : e
              )
            : [
                ...markPrevDone(s.liveActivityLog),
                {
                  id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  phase: 'thinking' as const,
                  text: latestLine,
                  done: false,
                  timestamp: evt.timestamp
                }
              ].slice(-40)
        return {
          activeRunId,
          liveThinkingBuffer: nextBuf,
          liveActivityLog: nextLog,
          latestLiveStatus: {
            phase: 'thinking',
            text: latestLine,
            updatedAt: evt.timestamp
          }
        }
      }
      if (evt.type === 'text_delta') {
        if (s.activeRunMeta?.capability === 'agent_chat') {
          return {
            activeRunId,
            liveChatStreamText: `${s.liveChatStreamText}${evt.delta}`,
            latestLiveStatus: {
              phase: 'generating',
              text: '正在输出回复…',
              updatedAt: evt.timestamp
            }
          }
        }
        if (s.latestLiveStatus?.phase === 'generating' && s.activeRunId === activeRunId) {
          return s
        }
        const genText = '正在整理结构化结果并校验字段…'
        const nextLog: LiveActivityEntry[] = [
          ...markPrevDone(s.liveActivityLog),
          {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            phase: 'generating' as const,
            text: genText,
            done: false,
            timestamp: evt.timestamp
          }
        ].slice(-40)
        return {
          activeRunId,
          liveThinkingBuffer: '',
          liveActivityLog: nextLog,
          latestLiveStatus: {
            phase: 'generating',
            text: genText,
            updatedAt: evt.timestamp
          }
        }
      }
      if (evt.type === 'turn_reset') {
        return {
          activeRunId,
          liveThinkingBuffer: '',
          liveChatStreamText: ''
        }
      }
      if (evt.type === 'completed' || evt.type === 'error') {
        return {
          activeRunId,
          liveThinkingBuffer: '',
          liveActivityLog: markPrevDone(s.liveActivityLog),
          latestLiveStatus: null
        }
      }
      return { activeRunId }
    })
  },

  exportProject: async (kind) => {
    const projectId = get().activeProjectId
    if (!projectId) return
    const result =
      kind === 'pptx'
        ? await window.aeStudio.exportPptx(projectId)
        : kind === 'xlsx'
          ? await window.aeStudio.exportXlsx(projectId)
          : await window.aeStudio.exportMarkdown(projectId)

    if (result.canceled) return
    if (result.success) {
      get().notify(`已导出：${result.filePath}`, 'success')
    } else {
      get().notify(result.error || '导出失败', 'error')
    }
  },

  notify: (message, tone = 'info', action) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    set((s) => ({ toasts: [...s.toasts, { id, message, tone, action }] }))
    setTimeout(
      () => {
        get().dismissToast(id)
      },
      action ? 7200 : 3800
    )
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
  }
}))

export function getCapabilityActionLabel(cap: AICapability): string {
  switch (cap) {
    case 'agent_chat':
      return 'Agent 对话'
    case 'brief_decode':
      return '拆解 Brief'
    case 'strategy_research':
      return '生成策略创意'
    case 'creative_refine':
      return '深化节点'
    case 'visual_generate':
      return '生成概念图'
    case 'execution_plan':
      return '拆解报价与物料'
  }
}
