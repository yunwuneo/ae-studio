import fs from 'fs'
import path from 'path'
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { IPC_CHANNELS } from '../shared/ipc'
import type {
  AIProviderKind,
  AISettings,
  ClientProfile,
  CreateProjectInput,
  Project,
  ReferenceCategory,
  ReferenceItem,
  RunAgentTaskInput,
  WebReferenceCandidate
} from '../shared/types'
import type { AIRuntimeService } from './ai/runtime'
import { generateMarkdownOutline, generatePptxFile, generateXlsxFile } from './export/exporter'
import { parseBriefDocument } from './parsers/briefParser'
import type { ResearchService } from './research/research'
import type { LocalWorkspaceStore } from './storage/store'

async function importBriefFromSourcePath(
  store: LocalWorkspaceStore,
  projectId: string,
  srcPath: string
): Promise<{
  canceled?: boolean
  fileName?: string
  filePath?: string
  extractedText?: string
  parseNote?: string
}> {
  if (!srcPath || !fs.existsSync(srcPath)) {
    return { canceled: true }
  }
  const fileName = path.basename(srcPath)
  const projectDir = store.getProjectWorkspaceDir(projectId)
  const destPath = path.join(projectDir, 'brief', fileName)
  if (path.resolve(srcPath) !== path.resolve(destPath)) {
    fs.copyFileSync(srcPath, destPath)
  }
  const parsed = await parseBriefDocument(destPath)
  return {
    canceled: false,
    fileName,
    filePath: destPath,
    extractedText: parsed.extractedText,
    parseNote: parsed.parseNote
  }
}

export function registerIpcHandlers(
  store: LocalWorkspaceStore,
  aiRuntime: AIRuntimeService,
  research: ResearchService,
  getMainWindow: () => BrowserWindow | null
): void {
  ipcMain.handle(IPC_CHANNELS.APP_GET_PLATFORM, () => process.platform)

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_GET_STATE, () => store.getSnapshot())

  ipcMain.handle(IPC_CHANNELS.CLIENT_SAVE, (_evt, client: ClientProfile) => {
    return store.saveClient(client)
  })

  ipcMain.handle(IPC_CHANNELS.CLIENT_DELETE, (_evt, clientId: string) => {
    store.deleteClient(clientId)
    return { ok: true }
  })

  ipcMain.handle(IPC_CHANNELS.PROJECT_CREATE, (_evt, input: CreateProjectInput) => {
    return store.createProject(input)
  })

  ipcMain.handle(IPC_CHANNELS.PROJECT_UPDATE, (_evt, project: Project) => {
    return store.updateProject(project)
  })

  ipcMain.handle(IPC_CHANNELS.PROJECT_DELETE, (_evt, projectId: string) => {
    store.deleteProject(projectId)
    return { ok: true }
  })

  ipcMain.handle(IPC_CHANNELS.PROJECT_OPEN_FOLDER, async (_evt, projectId: string) => {
    const dir = store.getProjectWorkspaceDir(projectId)
    await shell.openPath(dir)
    return { ok: true }
  })

  ipcMain.handle(IPC_CHANNELS.PROJECT_IMPORT_BRIEF_FILE, async (_evt, projectId: string) => {
    const win = getMainWindow()
    const openOpts: Electron.OpenDialogOptions = {
      title: '导入客户原始 Brief 文件',
      properties: ['openFile'],
      filters: [
        {
          name: 'Brief 文档与图片',
          extensions: ['txt', 'md', 'docx', 'pptx', 'xlsx', 'pdf', 'csv', 'json', 'png', 'jpg', 'jpeg', 'webp']
        },
        { name: '所有文件', extensions: ['*'] }
      ]
    }
    const result = win
      ? await dialog.showOpenDialog(win, openOpts)
      : await dialog.showOpenDialog(openOpts)

    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true }
    }

    return importBriefFromSourcePath(store, projectId, result.filePaths[0])
  })

  ipcMain.handle(
    IPC_CHANNELS.PROJECT_IMPORT_BRIEF_PATH,
    async (_evt, projectId: string, sourceFilePath: string) => {
      return importBriefFromSourcePath(store, projectId, sourceFilePath)
    }
  )

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_evt, settings: AISettings) => {
    return store.updateSettings(settings)
  })

  ipcMain.handle(IPC_CHANNELS.AI_DETECT_PROVIDERS, async () => {
    return aiRuntime.detectAllProviders()
  })

  ipcMain.handle(IPC_CHANNELS.AI_TEST_PROVIDER, async (_evt, kind: AIProviderKind) => {
    return aiRuntime.testProvider(kind)
  })

  ipcMain.handle(IPC_CHANNELS.AI_RUN_TASK, async (_evt, input: RunAgentTaskInput) => {
    return aiRuntime.runTask(input)
  })

  ipcMain.handle(IPC_CHANNELS.AI_CANCEL_RUN, (_evt, runId: string) => {
    return { ok: aiRuntime.cancelRun(runId) }
  })

  ipcMain.handle(IPC_CHANNELS.RESEARCH_SEARCH_IMAGES, async (_evt, query: string) => {
    return research.searchWebReferences(query)
  })

  ipcMain.handle(
    IPC_CHANNELS.RESEARCH_CACHE_REFERENCE,
    async (
      _evt,
      input: {
        projectId: string
        candidate: WebReferenceCandidate
        category: ReferenceCategory
        linkedZone?: string
        highlights?: string[]
      }
    ) => {
      const project = store.getProject(input.projectId)
      if (!project) throw new Error('未找到项目')

      const assetsDir = store.getProjectAssetsDir(project.id)
      const cached = await research.downloadImageToAssets(
        project.slug,
        assetsDir,
        input.candidate.thumbnailUrl || input.candidate.imageUrl
      )

      const item: ReferenceItem = {
        id: `ref-${Date.now()}`,
        type: 'visual_ref',
        title: input.candidate.title,
        sourceName: input.candidate.sourceName,
        sourceUrl: input.candidate.sourceUrl,
        imageUrl: input.candidate.imageUrl,
        localAssetUrl: cached?.localAssetUrl || '',
        localImagePath: cached?.localImagePath || '',
        category: input.category,
        highlights:
          input.highlights && input.highlights.length > 0
            ? input.highlights
            : ['联网检索收入的空间/视觉氛围参考，已缓存本地可嵌入 PPT 提案'],
        tags: input.candidate.tags.length > 0 ? input.candidate.tags : ['网络参考图'],
        linkedZone: input.linkedZone || '',
        isStarred: true,
        accentGradient: 'from-zinc-800 via-emerald-950 to-slate-900'
      }

      const updated = store.updateProject({
        ...project,
        references: [item, ...project.references]
      })
      return { item, project: updated }
    }
  )

  ipcMain.handle(IPC_CHANNELS.EXPORT_PPTX, async (_evt, projectId: string) => {
    const project = store.getProject(projectId)
    if (!project) return { success: false, error: '未找到项目' }
    const client = store.getClient(project.clientId)
    const defaultDir = path.join(store.getProjectWorkspaceDir(projectId), 'exports')
    const win = getMainWindow()

    const saveOpts: Electron.SaveDialogOptions = {
      title: '导出 PPT 提案大纲 (.pptx)',
      defaultPath: path.join(defaultDir, `${project.slug}-proposal.pptx`),
      filters: [{ name: 'PowerPoint 演示文稿', extensions: ['pptx'] }]
    }
    const save = win
      ? await dialog.showSaveDialog(win, saveOpts)
      : await dialog.showSaveDialog(saveOpts)

    if (save.canceled || !save.filePath) {
      return { success: false, canceled: true }
    }

    try {
      await generatePptxFile(project, client, save.filePath)
      shell.showItemInFolder(save.filePath)
      return { success: true, filePath: save.filePath }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : '导出 PPTX 失败' }
    }
  })

  ipcMain.handle(IPC_CHANNELS.EXPORT_XLSX, async (_evt, projectId: string) => {
    const project = store.getProject(projectId)
    if (!project) return { success: false, error: '未找到项目' }
    const defaultDir = path.join(store.getProjectWorkspaceDir(projectId), 'exports')
    const win = getMainWindow()

    const saveOpts: Electron.SaveDialogOptions = {
      title: '导出初始报价与物料清单 (.xlsx)',
      defaultPath: path.join(defaultDir, `${project.slug}-budget-materials.xlsx`),
      filters: [{ name: 'Excel 工作簿', extensions: ['xlsx'] }]
    }
    const save = win
      ? await dialog.showSaveDialog(win, saveOpts)
      : await dialog.showSaveDialog(saveOpts)

    if (save.canceled || !save.filePath) {
      return { success: false, canceled: true }
    }

    try {
      await generateXlsxFile(project, save.filePath)
      shell.showItemInFolder(save.filePath)
      return { success: true, filePath: save.filePath }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : '导出 Excel 失败' }
    }
  })

  ipcMain.handle(IPC_CHANNELS.EXPORT_MARKDOWN, async (_evt, projectId: string) => {
    const project = store.getProject(projectId)
    if (!project) return { success: false, error: '未找到项目' }
    const client = store.getClient(project.clientId)
    const defaultDir = path.join(store.getProjectWorkspaceDir(projectId), 'exports')
    const win = getMainWindow()

    const saveOpts: Electron.SaveDialogOptions = {
      title: '导出策略方案大纲 (.md)',
      defaultPath: path.join(defaultDir, `${project.slug}-strategy.md`),
      filters: [{ name: 'Markdown 文档', extensions: ['md'] }]
    }
    const save = win
      ? await dialog.showSaveDialog(win, saveOpts)
      : await dialog.showSaveDialog(saveOpts)

    if (save.canceled || !save.filePath) {
      return { success: false, canceled: true }
    }

    try {
      const md = generateMarkdownOutline(project, client)
      fs.writeFileSync(save.filePath, md, 'utf-8')
      shell.showItemInFolder(save.filePath)
      return { success: true, filePath: save.filePath }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : '导出 Markdown 失败' }
    }
  })

  ipcMain.handle(IPC_CHANNELS.SHELL_OPEN_EXTERNAL, async (_evt, url: string) => {
    if (url && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url)
    }
  })
}
