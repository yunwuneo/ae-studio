import { create } from 'zustand'
import type {
  AICapability,
  AISettings,
  AgentRunRecord,
  AgentStreamEvent,
  ClientProfile,
  CreateProjectInput,
  ExecutionSubView,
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

interface WorkspaceStore {
  initialized: boolean
  platform: NodeJS.Platform
  dataDir: string
  clients: ClientProfile[]
  projects: Project[]
  settings: AISettings | null
  recentRuns: AgentRunRecord[]
  detections: ProviderDetectionResult[]

  navSection: NavSection
  activeProjectId: string | null
  activeStage: ProjectStage
  strategySubView: StrategySubView
  executionSubView: ExecutionSubView

  sidebarCollapsed: boolean
  agentDrawerOpen: boolean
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
  selectProject: (projectId: string, stage?: ProjectStage) => void
  setActiveStage: (stage: ProjectStage) => void
  setStrategySubView: (view: StrategySubView) => void
  setExecutionSubView: (view: ExecutionSubView) => void
  setSidebarCollapsed: (v: boolean) => void
  setAgentDrawerOpen: (v: boolean) => void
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

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  initialized: false,
  platform: 'darwin',
  dataDir: '',
  clients: [],
  projects: [],
  settings: null,
  recentRuns: [],
  detections: [],

  navSection: 'project-workspace',
  activeProjectId: null,
  activeStage: 'strategy',
  strategySubView: 'directions',
  executionSubView: 'budget',

  sidebarCollapsed: false,
  agentDrawerOpen: false,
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
      void get().updateProject({ ...proj, stage: activeStage })
    }
  },

  setStrategySubView: (strategySubView) => set({ strategySubView }),
  setExecutionSubView: (executionSubView) => set({ executionSubView }),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setAgentDrawerOpen: (agentDrawerOpen) => set({ agentDrawerOpen }),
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
    set((s) => ({ clients: s.clients.filter((c) => c.id !== clientId) }))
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
    // Optimistic update for responsive editing
    set((s) => ({
      projects: s.projects.map((p) => (p.id === project.id ? project : p))
    }))
    const saved = await window.aeStudio.updateProject(project)
    set((s) => ({
      projects: s.projects.map((p) => (p.id === saved.id ? saved : p))
    }))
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
        activeProjectId: nextActive,
        navSection: nextActive ? s.navSection : 'projects'
      }
    })
    get().notify('项目已删除', 'info')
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
        activeStage:
          input.capability === 'strategy_research'
            ? 'strategy'
            : input.capability === 'execution_plan'
              ? 'execution'
              : s.activeStage,
        selectedSlideId: project.deckSlides[0]?.id ?? s.selectedSlideId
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
