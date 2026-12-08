import type {
  AIProviderKind,
  AISettings,
  AgentRunRecord,
  AgentStreamEvent,
  ClientProfile,
  CreateProjectInput,
  ExportResult,
  Project,
  ProviderDetectionResult,
  ProviderTestResult,
  ReferenceCategory,
  ReferenceItem,
  RunAgentTaskInput,
  WebReferenceCandidate,
  WorkspaceStateSnapshot
} from './types'

export const IPC_CHANNELS = {
  WORKSPACE_GET_STATE: 'workspace:get-state',
  CLIENT_SAVE: 'client:save',
  CLIENT_DELETE: 'client:delete',
  PROJECT_CREATE: 'project:create',
  PROJECT_UPDATE: 'project:update',
  PROJECT_DELETE: 'project:delete',
  PROJECT_IMPORT_BRIEF_FILE: 'project:import-brief-file',
  PROJECT_IMPORT_BRIEF_PATH: 'project:import-brief-path',
  PROJECT_OPEN_FOLDER: 'project:open-folder',
  SETTINGS_UPDATE: 'settings:update',
  AI_DETECT_PROVIDERS: 'ai:detect-providers',
  AI_TEST_PROVIDER: 'ai:test-provider',
  AI_RUN_TASK: 'ai:run-task',
  AI_CANCEL_RUN: 'ai:cancel-run',
  AI_STREAM_EVENT: 'ai:stream-event',
  RESEARCH_SEARCH_IMAGES: 'research:search-images',
  RESEARCH_CACHE_REFERENCE: 'research:cache-reference',
  EXPORT_PPTX: 'export:pptx',
  EXPORT_XLSX: 'export:xlsx',
  EXPORT_MARKDOWN: 'export:markdown',
  SHELL_OPEN_EXTERNAL: 'shell:open-external',
  APP_GET_PLATFORM: 'app:get-platform'
} as const

export interface ImportBriefResult {
  canceled?: boolean
  fileName?: string
  filePath?: string
  extractedText?: string
  parseNote?: string
}

export interface AEStudioAPI {
  getPlatform: () => Promise<NodeJS.Platform>
  getPathForFile: (file: File) => string
  getWorkspaceState: () => Promise<WorkspaceStateSnapshot>
  saveClient: (client: ClientProfile) => Promise<ClientProfile>
  deleteClient: (clientId: string) => Promise<{ ok: boolean }>
  createProject: (input: CreateProjectInput) => Promise<Project>
  updateProject: (project: Project) => Promise<Project>
  deleteProject: (projectId: string) => Promise<{ ok: boolean }>
  importBriefFile: (projectId: string) => Promise<ImportBriefResult>
  importBriefByPath: (projectId: string, sourceFilePath: string) => Promise<ImportBriefResult>
  openProjectFolder: (projectId: string) => Promise<{ ok: boolean }>
  updateSettings: (settings: AISettings) => Promise<AISettings>
  detectProviders: () => Promise<ProviderDetectionResult[]>
  testProvider: (kind: AIProviderKind) => Promise<ProviderTestResult>
  runAgentTask: (input: RunAgentTaskInput) => Promise<{
    run: AgentRunRecord
    project: Project
  }>
  cancelAgentRun: (runId: string) => Promise<{ ok: boolean }>
  onAgentStreamEvent: (callback: (event: AgentStreamEvent) => void) => () => void
  searchWebReferences: (query: string) => Promise<WebReferenceCandidate[]>
  cacheReferenceToProject: (input: {
    projectId: string
    candidate: WebReferenceCandidate
    category: ReferenceCategory
    linkedZone?: string
    highlights?: string[]
  }) => Promise<{ item: ReferenceItem; project: Project }>
  exportPptx: (projectId: string) => Promise<ExportResult>
  exportXlsx: (projectId: string) => Promise<ExportResult>
  exportMarkdown: (projectId: string) => Promise<ExportResult>
  openExternal: (url: string) => Promise<void>
}
