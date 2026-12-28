import type {
  AddLibraryToProjectInput,
  AnalyzeClientInput,
  AnalyzeClientResult,
  ClientCaseUrlFetchResult,
  ClientMediaResult,
  ClientMediaUploadBytesInput,
  CreateLibraryFromUrlInput,
  ImportClipboardImageInput,
  ImportLibraryFilesResult,
  LibraryImportDefaults,
  LibraryItem,
  PromoteReferenceInput,
  SaveLibraryItemInput,
  SetLibraryCoverBytesInput,
  WebClipResult,
  AIProviderKind,
  AISettings,
  AgentRunRecord,
  AgentStreamEvent,
  AgentThread,
  AgentToolDescriptor,
  AppLaunchContext,
  ClientProfile,
  CreateProjectInput,
  ExportResult,
  PickedBriefFile,
  Project,
  ProviderDetectionResult,
  ProviderTestResult,
  ReferenceCategory,
  ReferenceItem,
  RunAgentTaskInput,
  SendAgentChatInput,
  SendAgentChatResult,
  WebReferenceCandidate,
  WorkspaceStateSnapshot
} from './types'

export const IPC_CHANNELS = {
  WORKSPACE_GET_STATE: 'workspace:get-state',
  CLIENT_SAVE: 'client:save',
  CLIENT_DELETE: 'client:delete',
  CLIENT_ANALYZE: 'client:analyze',
  CLIENT_PICK_CASE_COVER: 'client:pick-case-cover',
  CLIENT_SAVE_CASE_COVER_BYTES: 'client:save-case-cover-bytes',
  CLIENT_FETCH_CASE_URL: 'client:fetch-case-url',
  CLIENT_EXPORT_MARKDOWN: 'client:export-markdown',
  PROJECT_CREATE: 'project:create',
  PROJECT_UPDATE: 'project:update',
  PROJECT_DELETE: 'project:delete',
  PROJECT_IMPORT_BRIEF_FILE: 'project:import-brief-file',
  PROJECT_IMPORT_BRIEF_PATH: 'project:import-brief-path',
  PROJECT_PICK_BRIEF_FILES: 'project:pick-brief-files',
  PROJECT_OPEN_FOLDER: 'project:open-folder',
  SETTINGS_UPDATE: 'settings:update',
  AI_DETECT_PROVIDERS: 'ai:detect-providers',
  AI_TEST_PROVIDER: 'ai:test-provider',
  AI_RUN_TASK: 'ai:run-task',
  AI_SEND_CHAT: 'ai:send-chat',
  AI_LIST_TOOLS: 'ai:list-tools',
  AI_CANCEL_RUN: 'ai:cancel-run',
  AI_STREAM_EVENT: 'ai:stream-event',
  AGENT_THREAD_SAVE: 'agent:thread-save',
  AGENT_THREAD_DELETE: 'agent:thread-delete',
  RESEARCH_SEARCH_IMAGES: 'research:search-images',
  RESEARCH_CACHE_REFERENCE: 'research:cache-reference',
  LIBRARY_LIST: 'library:list',
  LIBRARY_SAVE: 'library:save',
  LIBRARY_DELETE: 'library:delete',
  LIBRARY_ADD_THOUGHT: 'library:add-thought',
  LIBRARY_UPDATE_THOUGHT: 'library:update-thought',
  LIBRARY_DELETE_THOUGHT: 'library:delete-thought',
  LIBRARY_PREVIEW_URL: 'library:preview-url',
  LIBRARY_CREATE_FROM_URL: 'library:create-from-url',
  LIBRARY_REFETCH_URL: 'library:refetch-url',
  LIBRARY_IMPORT_FILES_DIALOG: 'library:import-files-dialog',
  LIBRARY_IMPORT_FILE_PATHS: 'library:import-file-paths',
  LIBRARY_IMPORT_CLIPBOARD_IMAGE: 'library:import-clipboard-image',
  LIBRARY_SET_COVER_DIALOG: 'library:set-cover-dialog',
  LIBRARY_SET_COVER_BYTES: 'library:set-cover-bytes',
  LIBRARY_OPEN_FILE: 'library:open-file',
  LIBRARY_REVEAL_FILE: 'library:reveal-file',
  LIBRARY_OPEN_FOLDER: 'library:open-folder',
  LIBRARY_PROMOTE_FROM_PROJECT: 'library:promote-from-project',
  LIBRARY_ADD_TO_PROJECT: 'library:add-to-project',
  EXPORT_PPTX: 'export:pptx',
  EXPORT_XLSX: 'export:xlsx',
  EXPORT_MARKDOWN: 'export:markdown',
  SHELL_OPEN_EXTERNAL: 'shell:open-external',
  APP_GET_PLATFORM: 'app:get-platform',
  APP_GET_LAUNCH_CONTEXT: 'app:get-launch-context'
} as const

export interface ImportBriefResult {
  canceled?: boolean
  fileName?: string
  filePath?: string
  extractedText?: string
  parseNote?: string
}

export type LibraryFileTarget = 'attachment' | 'cover'

export interface LibraryWebCaptureResult {
  item: LibraryItem
  preview: WebClipResult
  deduplicated?: false
}

export type CreateLibraryFromUrlResult = LibraryWebCaptureResult | { item: LibraryItem; deduplicated: true }

export type LibraryCoverDialogResult = { canceled: true } | { canceled: false; item: LibraryItem }

export interface LibraryProjectResult {
  item: LibraryItem
  project: Project
}

export interface LibraryAPI {
  listLibraryItems: () => Promise<LibraryItem[]>
  saveLibraryItem: (input: SaveLibraryItemInput) => Promise<LibraryItem>
  deleteLibraryItem: (itemId: string) => Promise<{ ok: boolean }>
  addLibraryThought: (itemId: string, content: string) => Promise<LibraryItem>
  updateLibraryThought: (itemId: string, thoughtId: string, content: string) => Promise<LibraryItem>
  deleteLibraryThought: (itemId: string, thoughtId: string) => Promise<LibraryItem>
  previewLibraryUrl: (url: string) => Promise<WebClipResult>
  createLibraryItemFromUrl: (input: CreateLibraryFromUrlInput) => Promise<CreateLibraryFromUrlResult>
  refetchLibraryItemUrl: (itemId: string, overwriteText?: boolean) => Promise<LibraryWebCaptureResult>
  importLibraryFilesDialog: (defaults?: LibraryImportDefaults) => Promise<ImportLibraryFilesResult>
  importLibraryFilePaths: (filePaths: string[], defaults?: LibraryImportDefaults) => Promise<ImportLibraryFilesResult>
  importLibraryClipboardImage: (input: ImportClipboardImageInput) => Promise<LibraryItem>
  setLibraryItemCoverDialog: (itemId: string) => Promise<LibraryCoverDialogResult>
  setLibraryItemCoverBytes: (input: SetLibraryCoverBytesInput) => Promise<LibraryItem>
  openLibraryItemFile: (itemId: string, target: LibraryFileTarget) => Promise<{ ok: boolean }>
  revealLibraryItemFile: (itemId: string, target: LibraryFileTarget) => Promise<{ ok: boolean }>
  openLibraryFolder: () => Promise<{ ok: boolean }>
  promoteReferenceToLibrary: (input: PromoteReferenceInput) => Promise<LibraryProjectResult>
  addLibraryItemToProject: (input: AddLibraryToProjectInput) => Promise<LibraryProjectResult & { reference: ReferenceItem }>
}

export interface AEStudioAPI extends LibraryAPI {
  getPlatform: () => Promise<NodeJS.Platform>
  getLaunchContext: () => Promise<AppLaunchContext>
  getPathForFile: (file: File) => string
  getWorkspaceState: () => Promise<WorkspaceStateSnapshot>
  saveClient: (client: ClientProfile) => Promise<ClientProfile>
  deleteClient: (clientId: string) => Promise<{ ok: boolean }>
  analyzeClient: (input: AnalyzeClientInput) => Promise<AnalyzeClientResult>
  pickClientCaseCover: () => Promise<ClientMediaResult>
  saveClientCaseCoverBytes: (input: ClientMediaUploadBytesInput) => Promise<ClientMediaResult>
  fetchClientCaseUrl: (url: string) => Promise<ClientCaseUrlFetchResult>
  exportClientMarkdown: (clientId: string) => Promise<ExportResult>
  createProject: (input: CreateProjectInput) => Promise<Project>
  updateProject: (project: Project) => Promise<Project>
  deleteProject: (projectId: string) => Promise<{ ok: boolean }>
  importBriefFile: (projectId: string) => Promise<ImportBriefResult>
  importBriefByPath: (projectId: string, sourceFilePath: string) => Promise<ImportBriefResult>
  pickBriefFiles: () => Promise<{ canceled: boolean; files: PickedBriefFile[] }>
  openProjectFolder: (projectId: string) => Promise<{ ok: boolean }>
  updateSettings: (settings: AISettings) => Promise<AISettings>
  detectProviders: () => Promise<ProviderDetectionResult[]>
  testProvider: (kind: AIProviderKind) => Promise<ProviderTestResult>
  runAgentTask: (input: RunAgentTaskInput) => Promise<{
    run: AgentRunRecord
    project: Project
  }>
  sendAgentChat: (input: SendAgentChatInput) => Promise<SendAgentChatResult>
  listAgentTools: () => Promise<AgentToolDescriptor[]>
  saveAgentThread: (thread: AgentThread) => Promise<AgentThread>
  deleteAgentThread: (threadId: string) => Promise<{ ok: boolean }>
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
