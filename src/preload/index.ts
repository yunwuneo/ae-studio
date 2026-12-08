import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC_CHANNELS, type AEStudioAPI } from '../shared/ipc'
import type { AgentStreamEvent } from '../shared/types'

const api: AEStudioAPI = {
  getPlatform: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_PLATFORM),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  getWorkspaceState: () => ipcRenderer.invoke(IPC_CHANNELS.WORKSPACE_GET_STATE),
  saveClient: (client) => ipcRenderer.invoke(IPC_CHANNELS.CLIENT_SAVE, client),
  deleteClient: (clientId) => ipcRenderer.invoke(IPC_CHANNELS.CLIENT_DELETE, clientId),
  createProject: (input) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_CREATE, input),
  updateProject: (project) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_UPDATE, project),
  deleteProject: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_DELETE, projectId),
  importBriefFile: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_IMPORT_BRIEF_FILE, projectId),
  importBriefByPath: (projectId, sourceFilePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROJECT_IMPORT_BRIEF_PATH, projectId, sourceFilePath),
  openProjectFolder: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_OPEN_FOLDER, projectId),
  updateSettings: (settings) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, settings),
  detectProviders: () => ipcRenderer.invoke(IPC_CHANNELS.AI_DETECT_PROVIDERS),
  testProvider: (kind) => ipcRenderer.invoke(IPC_CHANNELS.AI_TEST_PROVIDER, kind),
  runAgentTask: (input) => ipcRenderer.invoke(IPC_CHANNELS.AI_RUN_TASK, input),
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
  exportPptx: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_PPTX, projectId),
  exportXlsx: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_XLSX, projectId),
  exportMarkdown: (projectId) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_MARKDOWN, projectId),
  openExternal: (url) => ipcRenderer.invoke(IPC_CHANNELS.SHELL_OPEN_EXTERNAL, url)
}

contextBridge.exposeInMainWorld('aeStudio', api)
