import { randomUUID } from 'node:crypto'
import fs from 'fs'
import path from 'path'
import { BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import { z } from 'zod'
import { IPC_CHANNELS } from '../shared/ipc'
import {
  AddLibraryToProjectInputSchema,
  AgentThreadSchema,
  AnalyzeClientInputSchema,
  ClientMediaUploadBytesSchema,
  CreateLibraryFromUrlInputSchema,
  ImportClipboardImageInputSchema,
  LibraryImportDefaultsSchema,
  LibraryThoughtSchema,
  PromoteReferenceInputSchema,
  SaveLibraryItemInputSchema,
  SetLibraryCoverBytesInputSchema,
  type AIProviderKind,
  type AISettings,
  type AppLaunchContext,
  type ClientProfile,
  type CreateProjectInput,
  type Project,
  type ReferenceCategory,
  type ReferenceItem,
  type RunAgentTaskInput,
  type SendAgentChatInput,
  type WebReferenceCandidate
} from '../shared/types'
import type { AIRuntimeService } from './ai/runtime'
import { generateMarkdownOutline, generatePptxFile, generateXlsxFile } from './export/exporter'
import { LIBRARY_DOCUMENT_MIME_TYPES, parseBriefDocument } from './parsers/briefParser'
import { RASTER_MIME_TYPES } from './research/safeFetch'
import { previewWebUrl } from './research/webClipper'
import { readLibraryImageFile } from './storage/libraryFiles'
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
    const tempPath = path.join(projectDir, 'brief', `${randomUUID()}.tmp`)
    try {
      await fs.promises.copyFile(srcPath, tempPath, fs.constants.COPYFILE_EXCL)
      await fs.promises.rename(tempPath, destPath)
    } finally {
      await fs.promises.rm(tempPath, { force: true })
    }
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

function readClipboardImage(): Buffer {
  const image = clipboard.readImage()
  if (image.isEmpty()) throw new Error('剪贴板中没有图片')
  return image.toPNG()
}

function registerLibraryHandlers(store: LocalWorkspaceStore, getMainWindow: () => BrowserWindow | null): void {
  function handle<Args extends unknown[]>(
    channel: string,
    schema: z.ZodType<Args, z.ZodTypeDef, unknown>,
    handler: (...args: Args) => unknown
  ) {
    ipcMain.handle(channel, (_event, ...args) => handler(...schema.parse(args)))
  }

  function openDialog(options: Electron.OpenDialogOptions) {
    const win = getMainWindow()
    return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
  }

  const id = z.string().min(1)
  const content = LibraryThoughtSchema.shape.content.trim().min(1)
  const target = z.enum(['attachment', 'cover'])
  const imageExtensions = [...RASTER_MIME_TYPES.keys()].map((ext) => ext.slice(1))
  const documentExtensions = [...LIBRARY_DOCUMENT_MIME_TYPES.keys()].map((ext) => ext.slice(1))
  const defaults = LibraryImportDefaultsSchema.optional()

  handle(IPC_CHANNELS.LIBRARY_LIST, z.tuple([]), () => store.listLibraryItems())
  handle(IPC_CHANNELS.LIBRARY_SAVE, z.tuple([SaveLibraryItemInputSchema]), (input) => store.saveLibraryItem(input))
  handle(IPC_CHANNELS.LIBRARY_DELETE, z.tuple([id]), (itemId) => {
    store.deleteLibraryItem(itemId)
    return { ok: true }
  })
  handle(IPC_CHANNELS.LIBRARY_ADD_THOUGHT, z.tuple([id, content]), (itemId, text) =>
    store.addLibraryThought(itemId, text))
  handle(IPC_CHANNELS.LIBRARY_UPDATE_THOUGHT, z.tuple([id, id, content]), (itemId, thoughtId, text) =>
    store.updateLibraryThought(itemId, thoughtId, text))
  handle(IPC_CHANNELS.LIBRARY_DELETE_THOUGHT, z.tuple([id, id]), (itemId, thoughtId) =>
    store.deleteLibraryThought(itemId, thoughtId))

  handle(IPC_CHANNELS.LIBRARY_PREVIEW_URL, z.tuple([z.string().max(2048)]), previewWebUrl)
  handle(IPC_CHANNELS.LIBRARY_CREATE_FROM_URL, z.tuple([CreateLibraryFromUrlInputSchema]), (input) =>
    store.createLibraryItemFromUrl(input))
  handle(IPC_CHANNELS.LIBRARY_REFETCH_URL, z.tuple([id, z.boolean().optional()]), (itemId, overwriteText) =>
    store.refetchLibraryItemUrl(itemId, overwriteText))

  handle(IPC_CHANNELS.LIBRARY_IMPORT_FILES_DIALOG, z.tuple([defaults]), async (input) => {
    const result = await openDialog({
      title: '导入资产',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '图片与文档', extensions: [...imageExtensions, ...documentExtensions] }]
    })
    if (result.canceled) return { canceled: true, imported: [], deduplicatedIds: [], failed: [] }
    return store.importLibraryFilePaths(result.filePaths, input)
  })
  handle(IPC_CHANNELS.LIBRARY_IMPORT_FILE_PATHS, z.tuple([z.array(z.string().min(1)).max(50), defaults]), (paths, input) =>
    store.importLibraryFilePaths(paths, input))
  handle(IPC_CHANNELS.LIBRARY_IMPORT_CLIPBOARD_IMAGE, z.tuple([ImportClipboardImageInputSchema]), (input) => {
    const buffer = input.mode === 'native' ? readClipboardImage() : Buffer.from(input.bytes)
    return store.importLibraryClipboardImage(buffer, input.title, input.defaults)
  })
  handle(IPC_CHANNELS.LIBRARY_SET_COVER_DIALOG, z.tuple([id]), async (itemId) => {
    if (!store.getLibraryItem(itemId)) throw new Error('未找到资产库条目')
    const result = await openDialog({
      title: '选择资产封面',
      properties: ['openFile'],
      filters: [{ name: '图片', extensions: imageExtensions }]
    })
    if (result.canceled || !result.filePaths[0]) return { canceled: true }
    const item = store.setLibraryItemCoverBuffer(itemId, readLibraryImageFile(result.filePaths[0]))
    return { canceled: false, item }
  })
  handle(IPC_CHANNELS.LIBRARY_SET_COVER_BYTES, z.tuple([SetLibraryCoverBytesInputSchema]), (input) => {
    const buffer = input.mode === 'native' ? readClipboardImage() : Buffer.from(input.bytes)
    return store.setLibraryItemCoverBuffer(input.itemId, buffer)
  })

  handle(IPC_CHANNELS.LIBRARY_OPEN_FILE, z.tuple([id, target]), async (itemId, fileTarget) => {
    const filePath = store.resolveLibraryItemTargetFile(itemId, fileTarget)
    return { ok: filePath ? (await shell.openPath(filePath)) === '' : false }
  })
  handle(IPC_CHANNELS.LIBRARY_REVEAL_FILE, z.tuple([id, target]), (itemId, fileTarget) => {
    const filePath = store.resolveLibraryItemTargetFile(itemId, fileTarget)
    if (!filePath) return { ok: false }
    shell.showItemInFolder(filePath)
    return { ok: true }
  })
  handle(IPC_CHANNELS.LIBRARY_OPEN_FOLDER, z.tuple([]), async () =>
    ({ ok: (await shell.openPath(store.getLibraryFolderPath())) === '' }))

  handle(IPC_CHANNELS.LIBRARY_PROMOTE_FROM_PROJECT, z.tuple([PromoteReferenceInputSchema]), (input) =>
    store.promoteReferenceToLibrary(input))
  handle(IPC_CHANNELS.LIBRARY_ADD_TO_PROJECT, z.tuple([AddLibraryToProjectInputSchema]), (input) =>
    store.addLibraryItemToProject(input))
}

export function registerIpcHandlers(
  store: LocalWorkspaceStore,
  aiRuntime: AIRuntimeService,
  research: ResearchService,
  getMainWindow: () => BrowserWindow | null,
  launchContext: AppLaunchContext
): void {
  registerLibraryHandlers(store, getMainWindow)

  ipcMain.handle(IPC_CHANNELS.APP_GET_PLATFORM, () => process.platform)
  ipcMain.handle(IPC_CHANNELS.APP_GET_LAUNCH_CONTEXT, () => launchContext)

  ipcMain.handle(IPC_CHANNELS.WORKSPACE_GET_STATE, () => store.getSnapshot())

  ipcMain.handle(IPC_CHANNELS.CLIENT_SAVE, (_evt, client: ClientProfile) => {
    return store.saveClient(client)
  })

  ipcMain.handle(IPC_CHANNELS.CLIENT_DELETE, (_evt, clientId: string) => {
    store.deleteClient(z.string().min(1).parse(clientId))
    return { ok: true }
  })

  ipcMain.handle(IPC_CHANNELS.CLIENT_ANALYZE, async (_evt, input: unknown) => {
    return aiRuntime.analyzeClient(AnalyzeClientInputSchema.parse(input))
  })

  ipcMain.handle(IPC_CHANNELS.CLIENT_PICK_CASE_COVER, async () => {
    const win = getMainWindow()
    const imageExtensions = [...RASTER_MIME_TYPES.keys()].map((ext) => ext.slice(1))
    const openOpts: Electron.OpenDialogOptions = {
      title: '选择过往案例封面图',
      properties: ['openFile'],
      filters: [{ name: '图片', extensions: imageExtensions }]
    }
    const result = win
      ? await dialog.showOpenDialog(win, openOpts)
      : await dialog.showOpenDialog(openOpts)
    if (result.canceled || !result.filePaths[0]) {
      return { canceled: true }
    }
    const saved = store.saveClientMediaBuffer(readLibraryImageFile(result.filePaths[0]))
    return { canceled: false, ...saved }
  })

  ipcMain.handle(IPC_CHANNELS.CLIENT_SAVE_CASE_COVER_BYTES, (_evt, rawInput: unknown) => {
    const input = ClientMediaUploadBytesSchema.parse(rawInput)
    const buffer = input.mode === 'native' ? readClipboardImage() : Buffer.from(input.bytes)
    const saved = store.saveClientMediaBuffer(buffer)
    return { canceled: false, ...saved }
  })

  ipcMain.handle(IPC_CHANNELS.CLIENT_FETCH_CASE_URL, async (_evt, rawUrl: unknown) => {
    const url = z.string().trim().min(1).max(2048).parse(rawUrl)
    return store.fetchClientCaseUrl(url)
  })

  ipcMain.handle(IPC_CHANNELS.CLIENT_EXPORT_MARKDOWN, async (_evt, rawClientId: unknown) => {
    const clientId = z.string().min(1).parse(rawClientId)
    const client = store.getClient(clientId)
    if (!client) return { success: false, error: '未找到客户档案' }
    const win = getMainWindow()
    const safeSlug =
      client.name
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'client'
    const saveOpts: Electron.SaveDialogOptions = {
      title: '导出客户全案档案与过往案例分析 (.md)',
      defaultPath: path.join(store.getDataDir(), `${safeSlug}-dossier.md`),
      filters: [{ name: 'Markdown 文档', extensions: ['md'] }]
    }
    const save = win
      ? await dialog.showSaveDialog(win, saveOpts)
      : await dialog.showSaveDialog(saveOpts)
    if (save.canceled || !save.filePath) {
      return { success: false, canceled: true }
    }
    try {
      const md = store.renderClientMarkdown(clientId)
      fs.writeFileSync(save.filePath, md, 'utf-8')
      shell.showItemInFolder(save.filePath)
      return { success: true, filePath: save.filePath }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : '导出客户档案失败' }
    }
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
    if (!store.getProject(z.string().min(1).parse(projectId))) return { ok: false }
    const dir = store.getProjectWorkspaceDir(projectId)
    return { ok: (await shell.openPath(dir)) === '' }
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

  ipcMain.handle(IPC_CHANNELS.PROJECT_PICK_BRIEF_FILES, async () => {
    const win = getMainWindow()
    const openOpts: Electron.OpenDialogOptions = {
      title: '选择客户 Brief 文件',
      properties: ['openFile', 'multiSelections'],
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
      return { canceled: true, files: [] }
    }
    return {
      canceled: false,
      files: result.filePaths.map((filePath) => {
        const name = path.basename(filePath)
        const ext = path.extname(name).replace(/^\./, '').toLowerCase()
        return { name, path: filePath, ext }
      })
    }
  })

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

  ipcMain.handle(IPC_CHANNELS.AI_LIST_TOOLS, () => {
    return aiRuntime.listTools()
  })

  ipcMain.handle(IPC_CHANNELS.AI_SEND_CHAT, async (_evt, input: SendAgentChatInput) => {
    const schema = z.object({
      message: z.string().trim().min(1).max(20000),
      projectId: z.string().min(1).optional(),
      clientId: z.string().min(1).optional(),
      activeStage: z.enum(['brief', 'strategy', 'execution']).optional(),
      activeView: z.string().max(64).optional(),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            content: z.string().max(12000)
          })
        )
        .max(20)
        .optional(),
      providerOverride: z
        .enum([
          'local-antigravity',
          'local-codex',
          'local-claude-code',
          'local-kimi-code',
          'api-openai-compat',
          'api-anthropic',
          'api-gemini',
          'api-image',
          'builtin-demo'
        ])
        .optional(),
      modelOverride: z.string().max(120).optional(),
      reasoningEffort: z.enum(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']).optional()
    })
    return aiRuntime.sendChat(schema.parse(input))
  })

  ipcMain.handle(IPC_CHANNELS.AGENT_THREAD_SAVE, (_evt, thread: unknown) => {
    return store.saveAgentThread(AgentThreadSchema.parse(thread))
  })

  ipcMain.handle(IPC_CHANNELS.AGENT_THREAD_DELETE, (_evt, threadId: string) => {
    store.deleteAgentThread(z.string().min(1).parse(threadId))
    return { ok: true }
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
      const remoteImageUrl = input.candidate.thumbnailUrl || input.candidate.imageUrl
      const cached = await research.downloadImageToAssets(project.slug, assetsDir, remoteImageUrl)

      const latest = store.getProject(input.projectId)
      if (!latest) throw new Error('项目已被删除，无法保存参考')
      const item: ReferenceItem = {
        id: `ref-${randomUUID()}`,
        type: 'visual_ref',
        title: input.candidate.title,
        sourceName: input.candidate.sourceName,
        sourceUrl: input.candidate.sourceUrl,
        imageUrl: cached?.imageUrl || '',
        localAssetUrl: cached?.localAssetUrl || '',
        localImagePath: cached?.localImagePath || '',
        category: input.category,
        highlights:
          input.highlights && input.highlights.length > 0
            ? input.highlights
            : [cached ? '联网检索收录的空间/视觉氛围参考，已缓存本地可嵌入 PPT 提案' : '联网检索收录的空间/视觉氛围参考'],
        tags: input.candidate.tags.length > 0 ? input.candidate.tags : ['网络参考图'],
        linkedZone: input.linkedZone || '',
        isStarred: true,
        accentGradient: 'from-zinc-800 via-emerald-950 to-slate-900'
      }

      const updated = store.updateProject({
        ...latest,
        references: [item, ...latest.references]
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
      await generatePptxFile(project, client, save.filePath, (fileName) => store.resolveAssetFilePath(project.slug, fileName))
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
    const target = new URL(z.string().min(1).parse(url))
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return
    await shell.openExternal(target.href)
  })
}
