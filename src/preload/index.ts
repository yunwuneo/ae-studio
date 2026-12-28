import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC_CHANNELS, type AEStudioAPI } from '../shared/ipc'
import type { AgentStreamEvent } from '../shared/types'

const api: AEStudioAPI = {
  getPlatform: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_PLATFORM),
  getLaunchContext: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_LAUNCH_CONTEXT),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  getWorkspaceState: () => ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_GET_STATE),
  saveClient: (client) => ipcRenderer.invoke(IPC_CHANNELS.CLIENT_SAVE, client),
  deleteClient: (clientId) => ipcRenderer.invoke(IPC_CHANNELS.CLIENT_DELETE, clientId),
  analyzeClient: (input) => ipcRenderer.invoke(IPC_CHANNELS.CLIENT_ANALYZE, input),
  pickClientCaseCover: () => ipcRenderer.invoke(IPC_CHANNELS.CLIENT_PICK_CASE_COVER),
  saveClientCaseCoverBytes: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLIENT_SAVE_CASE_COVER_BYTES, input),
  fetchClientCaseUrl: (url) => ipcRenderer.invoke(IPC_CHANNELS.CLIENT_FETCH_CASE_URL, url),
  exportClientMarkdown: (clientId) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLIENT_EXPORT_MARKDOWN, clientId),
  createProject: (input) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_CREATE, input),
  updateProject: (project) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_UPDATE, project),
  deleteProject: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_DELETE, projectId),
  importBriefFile: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_IMPORT_BRIEF_FILE, projectId),
  importBriefByPath: (projectId, sourceFilePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROJECT_IMPORT_BRIEF_PATH, projectId, sourceFilePath),
  pickBriefFiles: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_PICK_BRIEF_FILES),
  openProjectFolder: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_OPEN_FOLDER, projectId),
  updateSettings: (settings) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, settings),
  detectProviders: () => ipcRenderer.invoke(IPC_CHANNELS.AI_DETECT_PROVIDERS),
  testProvider: (kind) => ipcRenderer.invoke(IPC_CHANNELS.AI_TEST_PROVIDER, kind),
  runAgentTask: (input) => ipcRenderer.invoke(IPC_CHANNELS.AI_RUN_TASK, input),
  sendAgentChat: (input) => ipcRenderer.invoke(IPC_CHANNELS.AI_SEND_CHAT, input),
  listAgentTools: () => ipcRenderer.invoke(IPC_CHANNELS.AI_LIST_TOOLS),
  saveAgentThread: (thread) => ipcRenderer.invoke(IPC_CHANNELS.AGENT_THREAD_SAVE, thread),
  deleteAgentThread: (threadId) => ipcRenderer.invoke(IPC_CHANNELS.AGENT_THREAD_DELETE, threadId),
  cancelAgentRun: (runId) => ipcRenderer.invoke(IPC_CHANNELS.AI_CANCEL_RUN, runId),
  onAgentStreamEvent: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, data: AgentStreamEvent): void => {
      callback(data)
    }
    ipcRenderer.on(IPC_CHANNELS.AI_STREAM_EVENT, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.AI_STREAM_EVENT, listener)
    }
  },
  searchWebReferences: (query) => ipcRenderer.invoke(IPC_CHANNELS.RESEARCH_SEARCH_IMAGES, query),
  cacheReferenceToProject: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.RESEARCH_CACHE_REFERENCE, input),
  listLibraryItems: () =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_LIST),
  saveLibraryItem: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_SAVE, input),
  deleteLibraryItem: (itemId) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_DELETE, itemId),
  addLibraryThought: (itemId, content) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_ADD_THOUGHT, itemId, content),
  updateLibraryThought: (itemId, thoughtId, content) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_UPDATE_THOUGHT, itemId, thoughtId, content),
  deleteLibraryThought: (itemId, thoughtId) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_DELETE_THOUGHT, itemId, thoughtId),
  previewLibraryUrl: (url) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_PREVIEW_URL, url),
  createLibraryItemFromUrl: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_CREATE_FROM_URL, input),
  refetchLibraryItemUrl: (itemId, overwriteText) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_REFETCH_URL, itemId, overwriteText),
  importLibraryFilesDialog: (defaults) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_IMPORT_FILES_DIALOG, defaults),
  importLibraryFilePaths: (filePaths, defaults) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_IMPORT_FILE_PATHS, filePaths, defaults),
  importLibraryClipboardImage: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_IMPORT_CLIPBOARD_IMAGE, input),
  setLibraryItemCoverDialog: (itemId) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_SET_COVER_DIALOG, itemId),
  setLibraryItemCoverBytes: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_SET_COVER_BYTES, input),
  openLibraryItemFile: (itemId, target) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_OPEN_FILE, itemId, target),
  revealLibraryItemFile: (itemId, target) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_REVEAL_FILE, itemId, target),
  openLibraryFolder: () =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_OPEN_FOLDER),
  promoteReferenceToLibrary: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_PROMOTE_FROM_PROJECT, input),
  addLibraryItemToProject: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_ADD_TO_PROJECT, input),
  exportPptx: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_PPTX, projectId),
  exportXlsx: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_XLSX, projectId),
  exportMarkdown: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_MARKDOWN, projectId),
  openExternal: (url) => ipcRenderer.invoke(IPC_CHANNELS.SHELL_OPEN_EXTERNAL, url)
}

contextBridge.exposeInMainWorld('aeStudio', api)
