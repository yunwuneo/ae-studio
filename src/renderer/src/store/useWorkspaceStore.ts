import { create } from 'zustand'
import type { LibraryAPI } from '@shared/ipc'
import type {
  AICapability,
  AISettings,
  AgentRunRecord,
  AgentStreamEvent,
  ClientProfile,
  CreateProjectInput,
  ExecutionSubView,
  LibraryItem,
  Project,
  ProjectStage,
  ProviderDetectionResult,
  RunAgentTaskInput,
  StrategySubView
} from '@shared/types'

export type NavSection = 'projects' | 'clients' | 'library' | 'settings' | 'project-workspace'

export interface ToastItem {
  id: string
  message: string
  tone: 'info' | 'success' | 'error'
}

export interface LiveAgentStatus {
  phase: 'status' | 'tool' | 'thinking' | 'generating'
  text: string
  updatedAt: string
}

export interface ActiveRunMeta {
  projectId: string
  capability: AICapability
  title: string
  instruction?: string
  startedAt: string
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
  activeStage: ProjectStage
  strategySubView: StrategySubView
  executionSubView: ExecutionSubView

  sidebarCollapsed: boolean
  agentDrawerOpen: boolean
  copilotDraftPrompt: string
  commandPaletteOpen: boolean
  newProjectModalOpen: boolean

  selectedMindmapNodeId: string | null
  selectedSlideId: string | null

  isAgentRunning: boolean
  activeRunId: string | null
  activeRunMeta: ActiveRunMeta | null
  latestLiveStatus: LiveAgentStatus | null
  liveThinkingBuffer: string
  copilotClearedAt: Record<string, string>
  toasts: ToastItem[]

  bootstrap: () => Promise<void>
  refreshDetections: () => Promise<void>
  setNavSection: (section: NavSection) => void
  openLibrary: (context?: LibraryNavContext) => void
  consumeLibraryNavContext: () => LibraryNavContext | null
  openClient: (clientId: string | null) => void
  selectProject: (projectId: string, stage?: ProjectStage) => void
  setActiveStage: (stage: ProjectStage) => void
  setStrategySubView: (view: StrategySubView) => void
  setExecutionSubView: (view: ExecutionSubView) => void
  setSidebarCollapsed: (v: boolean) => void
  setAgentDrawerOpen: (v: boolean) => void
  openCopilotWithPrompt: (prompt?: string) => void
  clearCopilotDraftPrompt: () => void
  setCommandPaletteOpen: (v: boolean) => void
  setNewProjectModalOpen: (v: boolean) => void
  setSelectedMindmapNodeId: (id: string | null) => void
  setSelectedSlideId: (id: string | null) => void
  clearCopilotView: (projectId: string) => void

  saveClient: (client: ClientProfile) => Promise<void>
  deleteClient: (clientId: string) => Promise<void>
  createProject: (input: CreateProjectInput) => Promise<Project>
  updateProject: (project: Project) => Promise<void>
  replaceProjectState: (project: Project) => void
  deleteProject: (projectId: string) => Promise<void>
  updateSettings: (settings: AISettings) => Promise<void>

  runAgentTask: (input: RunAgentTaskInput) => Promise<void>
  cancelActiveRun: () => Promise<void>
  pushStreamEvent: (evt: AgentStreamEvent) => void

  exportProject: (kind: 'pptx' | 'xlsx' | 'md') => Promise<void>
  notify: (message: string, tone?: ToastItem['tone']) => void
  dismissToast: (id: string) => void
}

function applyLibraryItems(items: LibraryItem[]) {
  if (items.length) useWorkspaceStore.setState((state) => ({
    libraryItems: upsertLibraryItems(state.libraryItems, items.filter(({ id }) => !state.deletedLibraryIds.has(id)))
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
    references: project.references.map((ref) => ref.libraryItemId === itemId ? { ...ref, libraryItemId: undefined } : ref)
  }
}

function patchLibraryItem(item: LibraryItem): void {
  useWorkspaceStore.setState((state) => {
    if (state.deletedLibraryIds.has(item.id)) return state
    const previous = state.libraryItems.find(({ id }) => id === item.id)
    if (!previous || previous.updatedAt > item.updatedAt) return state
    const removed = new Set(previous.linkedProjectIds.filter((id) => !item.linkedProjectIds.includes(id)))
    return {
      libraryItems: state.libraryItems.map((entry) => entry === previous ? item : entry),
      projects: removed.size ? state.projects.map((project) => removed.has(project.id) ? dropLibraryLink(project, item.id) : project)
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
      projects: state.projects.map((entry) => entry.id === project.id ? project : entry),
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

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  initialized: false,
  platform: 'darwin',
  dataDir: '',
  clients: [],
  projects: [],
  libraryItems: [],
  deletedLibraryIds: new Set(),
  settings: null,
  recentRuns: [],
  detections: [],

  navSection: 'project-workspace',
  libraryNavContext: null,
  selectedClientId: null,
  activeProjectId: null,
  activeStage: 'strategy',
  strategySubView: 'directions',
  executionSubView: 'budget',

  sidebarCollapsed: false,
  agentDrawerOpen: false,
  copilotDraftPrompt: '',
  commandPaletteOpen: false,
  newProjectModalOpen: false,

  selectedMindmapNodeId: null,
  selectedSlideId: null,

  isAgentRunning: false,
  activeRunId: null,
  activeRunMeta: null,
  latestLiveStatus: null,
  liveThinkingBuffer: '',
  copilotClearedAt: {},
  toasts: [],

  bootstrap: async () => {
    const [platform, snapshot, detections] = await Promise.all([
      window.aeStudio.getPlatform(),
      window.aeStudio.getWorkspaceState(),
      window.aeStudio.detectProviders()
    ])
    const firstProject = snapshot.projects[0] || null
    set({
      initialized: true,
      platform,
      dataDir: snapshot.dataDir,
      clients: snapshot.clients,
      projects: snapshot.projects,
      libraryItems: snapshot.libraryItems,
      settings: snapshot.settings,
      recentRuns: snapshot.recentRuns,
      detections,
      activeProjectId: firstProject?.id ?? null,
      activeStage: firstProject?.stage ?? 'brief',
      navSection: firstProject ? 'project-workspace' : 'projects',
      selectedSlideId: firstProject?.deckSlides[0]?.id ?? null
    })
  },

  refreshDetections: async () => {
    const detections = await window.aeStudio.detectProviders()
    set({ detections })
    get().notify('已完成本机 AI Agent 与 API 状态重新探测', 'info')
  },

  setNavSection: (navSection) => set({ navSection }),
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
      activeStage: stage ?? proj.stage,
      selectedMindmapNodeId: proj.mindmap.nodes[0]?.id ?? null,
      selectedSlideId: proj.deckSlides[0]?.id ?? null
    })
  },

  setActiveStage: (activeStage) => {
    const { activeProjectId, projects } = get()
    set({ activeStage })
    const proj = projects.find((p) => p.id === activeProjectId)
    if (proj && proj.stage !== activeStage) {
      void get().updateProject({ ...proj, stage: activeStage }).catch((error) => {
        const current = get().projects.find(({ id }) => id === proj.id)
        if (get().activeProjectId === proj.id && get().activeStage === activeStage && current) set({ activeStage: current.stage })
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
  setNewProjectModalOpen: (newProjectModalOpen) => set({ newProjectModalOpen }),
  setSelectedMindmapNodeId: (selectedMindmapNodeId) => set({ selectedMindmapNodeId }),
  setSelectedSlideId: (selectedSlideId) => set({ selectedSlideId }),
  clearCopilotView: (projectId) =>
    set((s) => ({
      copilotClearedAt: { ...s.copilotClearedAt, [projectId]: new Date().toISOString() }
    })),

  saveClient: async (client) => {
    const saved = await window.aeStudio.saveClient(client)
    set((s) => {
      const exists = s.clients.some((c) => c.id === saved.id)
      return {
        clients: exists
          ? s.clients.map((c) => (c.id === saved.id ? saved : c))
          : [saved, ...s.clients]
      }
    })
    get().notify(`客户档案「${saved.name}」已保存并同步至 Agent 上下文`, 'success')
  },

  deleteClient: async (clientId) => {
    await window.aeStudio.deleteClient(clientId)
    set((state) => ({
      clients: state.clients.filter((client) => client.id !== clientId),
      projects: state.projects.map((project) => project.clientId === clientId ? { ...project, clientId: '' } : project),
      libraryItems: state.libraryItems.map((item) => item.linkedClientIds.includes(clientId)
        ? { ...item, linkedClientIds: item.linkedClientIds.filter((id) => id !== clientId) }
        : item)
    }))
    get().notify('客户档案已删除', 'info')
  },

  createProject: async (input) => {
    const created = await window.aeStudio.createProject(input)
    set((s) => ({
      projects: [created, ...s.projects],
      activeProjectId: created.id,
      activeStage: 'brief',
      navSection: 'project-workspace',
      newProjectModalOpen: false
    }))
    get().notify(`已新建项目「${created.name}」`, 'success')
    return created
  },

  updateProject: async (project) => {
    const previous = get().projects.find(({ id }) => id === project.id)
    const pending = { ...project }
    set((s) => ({
      projects: s.projects.map((p) => p.id === project.id ? pending : p)
    }))
    try {
      const saved = await window.aeStudio.updateProject(pending)
      projectWriteResults.set(pending, { project: saved })
      const links = new Set(saved.references.map((ref) => ref.libraryItemId))
      const removed = new Set(previous?.references.flatMap(({ libraryItemId }) =>
        libraryItemId && !links.has(libraryItemId) ? [libraryItemId] : []))
      set((s) => {
        const displayed = s.projects.find(({ id }) => id === saved.id)
        if (!displayed) return s
        const current = displayed === pending ? saved : displayed
        const currentLinks = new Set(current.references.map((ref) => ref.libraryItemId))
        return {
          projects: s.projects.map((p) => p === pending ? saved : p),
          libraryItems: s.libraryItems.map((item) => removed.has(item.id) && !currentLinks.has(item.id)
            ? { ...item, linkedProjectIds: item.linkedProjectIds.filter((id) => id !== saved.id) }
            : item)
        }
      })
    } catch (error) {
      projectWriteResults.set(pending, { project: previous })
      const rollback = resolveProjectWrite(previous)
      if (rollback) set((s) => ({ projects: s.projects.map((p) => p === pending ? rollback : p) }))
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
      const nextActive = s.activeProjectId === projectId ? remaining[0]?.id ?? null : s.activeProjectId
      return {
        projects: remaining,
        libraryItems: s.libraryItems.map((item) => item.linkedProjectIds.includes(projectId)
          ? { ...item, linkedProjectIds: item.linkedProjectIds.filter((id) => id !== projectId) }
          : item),
        activeProjectId: nextActive,
        navSection: nextActive ? s.navSection : 'projects'
      }
    })
    get().notify('项目已删除', 'info')
  },

  saveLibraryItem: (input) => input.id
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

  addLibraryThought: (itemId, content) => applyLibraryPatch(window.aeStudio.addLibraryThought(itemId, content)),
  updateLibraryThought: (itemId, thoughtId, content) =>
    applyLibraryPatch(window.aeStudio.updateLibraryThought(itemId, thoughtId, content)),
  deleteLibraryThought: (itemId, thoughtId) => applyLibraryPatch(window.aeStudio.deleteLibraryThought(itemId, thoughtId)),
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
  importLibraryClipboardImage: (input) => applyLibraryItem(window.aeStudio.importLibraryClipboardImage(input)),

  setLibraryItemCoverDialog: async (itemId) => {
    const result = await window.aeStudio.setLibraryItemCoverDialog(itemId)
    if (!result.canceled) patchLibraryItem(result.item)
    return result
  },
  setLibraryItemCoverBytes: (input) => applyLibraryPatch(window.aeStudio.setLibraryItemCoverBytes(input)),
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

  updateSettings: async (settings) => {
    const saved = await window.aeStudio.updateSettings(settings)
    set({ settings: saved })
    get().notify('AI 模型与路由配置已保存', 'success')
  },

  runAgentTask: async (input) => {
    const startedAt = new Date().toISOString()
    const title = getCapabilityActionLabel(input.capability)
    set({
      isAgentRunning: true,
      activeRunMeta: {
        projectId: input.projectId,
        capability: input.capability,
        title,
        instruction: input.instruction?.trim() || undefined,
        startedAt
      },
      latestLiveStatus: {
        phase: 'status',
        text: '正在准备项目上下文与 Agent 通道…',
        updatedAt: startedAt
      },
      liveThinkingBuffer: ''
    })
    try {
      const { run, project } = await window.aeStudio.runAgentTask(input)
      set((s) => ({
        isAgentRunning: false,
        activeRunId: null,
        activeRunMeta: null,
        latestLiveStatus: null,
        liveThinkingBuffer: '',
        projects: s.projects.map((p) => (p.id === project.id ? project : p)),
        recentRuns: [run, ...s.recentRuns.filter((r) => r.id !== run.id)].slice(0, 30),
        activeStage: s.activeProjectId === project.id &&
          (input.capability === 'strategy_research' || input.capability === 'execution_plan')
          ? project.stage : s.activeStage,
        selectedSlideId: s.activeProjectId === project.id
          ? project.deckSlides[0]?.id ?? s.selectedSlideId : s.selectedSlideId
      }))
      get().notify(run.summary || 'AI 任务执行完成', 'success')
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
        liveThinkingBuffer: '',
        recentRuns: [failedRecord, ...s.recentRuns.filter((r) => r.id !== failedRecord.id)].slice(
          0,
          30
        )
      }))
      get().notify(message, 'error')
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
      liveThinkingBuffer: ''
    })
    get().notify('已中止当前 AI 任务', 'info')
  },

  pushStreamEvent: (evt) => {
    set((s) => {
      if (!s.isAgentRunning) return s
      const activeRunId = evt.runId

      if (evt.type === 'status') {
        return {
          activeRunId,
          liveThinkingBuffer: '',
          latestLiveStatus: { phase: 'status', text: evt.message, updatedAt: evt.timestamp }
        }
      }
      if (evt.type === 'tool_call') {
        return {
          activeRunId,
          liveThinkingBuffer: '',
          latestLiveStatus: {
            phase: 'tool',
            text: evt.summary || `正在调用 ${evt.toolName}…`,
            updatedAt: evt.timestamp
          }
        }
      }
      if (evt.type === 'tool_result') {
        return {
          activeRunId,
          latestLiveStatus: { phase: 'tool', text: evt.summary, updatedAt: evt.timestamp }
        }
      }
      if (evt.type === 'thinking') {
        const nextBuf = `${s.liveThinkingBuffer}${evt.delta}`.slice(-280)
        return {
          activeRunId,
          liveThinkingBuffer: nextBuf,
          latestLiveStatus: {
            phase: 'thinking',
            text: extractLatestThinkingLine(nextBuf),
            updatedAt: evt.timestamp
          }
        }
      }
      if (evt.type === 'text_delta') {
        // Avoid dumping raw JSON tokens or spamming re-renders once output generation starts
        if (s.latestLiveStatus?.phase === 'generating' && s.activeRunId === activeRunId) {
          return s
        }
        return {
          activeRunId,
          liveThinkingBuffer: '',
          latestLiveStatus: {
            phase: 'generating',
            text: '正在整理结构化结果并同步到画布…',
            updatedAt: evt.timestamp
          }
        }
      }
      if (evt.type === 'completed' || evt.type === 'error') {
        return {
          activeRunId,
          liveThinkingBuffer: '',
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
      get().notify(`导出成功：${result.filePath}`, 'success')
    } else {
      get().notify(result.error || '导出失败', 'error')
    }
  },

  notify: (message, tone = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    set((s) => ({ toasts: [...s.toasts, { id, message, tone }] }))
    setTimeout(() => {
      get().dismissToast(id)
    }, 4200)
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
  }
}))

export function getCapabilityActionLabel(cap: AICapability): string {
  switch (cap) {
    case 'brief_decode':
      return 'AI 拆解 Brief'
    case 'strategy_research':
      return '生成多套策略创意'
    case 'creative_refine':
      return '局部深化节点'
    case 'visual_generate':
      return '生成概念氛围图'
    case 'execution_plan':
      return '拆解报价与物料'
  }
}
