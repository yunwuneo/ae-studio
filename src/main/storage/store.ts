import { randomUUID } from 'node:crypto'
import fs from 'fs'
import path from 'path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { EVENT_DOMAIN_PRESETS } from '../../shared/presets'
import {
  AgentThreadSchema,
  ClientProfileSchema,
  LibraryItemSchema,
  AlignmentQuestionSchema,
  BudgetItemSchema,
  DecodedBriefSchema,
  DeckSlideSchema,
  EventTypeSchema,
  MaterialItemSchema,
  ReferenceItemSchema,
  SaveLibraryItemInputSchema,
  StrategyDirectionSchema,
  TimelineMilestoneSchema,
  toReferenceCategory,
  type AddLibraryToProjectInput,
  type ClientCaseUrlFetchResult,
  type CreateLibraryFromUrlInput,
  type ImportLibraryFilesResult,
  type LibraryAttachment,
  type LibraryImportDefaults,
  type LibraryItem,
  type PromoteReferenceInput,
  type ReferenceItem,
  type SaveLibraryItemInput,
  type WebClipResult,
  type AISettings,
  type AgentRunRecord,
  type AgentThread,
  type ClientProfile,
  type CreateProjectInput,
  type Project,
  type WorkspaceStateSnapshot
} from '../../shared/types'
import { LIBRARY_DOCUMENT_MIME_TYPES, parseLibraryDocument } from '../parsers/briefParser'
import { MAX_RASTER_BYTES, parsePublicHttpUrl, RASTER_MIME_TYPES, sniffRasterImage } from '../research/safeFetch'
import { captureWebUrl, downloadSafeCoverImage } from '../research/webClipper'
import { renderClientDossierMarkdown } from './clientContext'
import { referencedLibraryIds, renderProjectLibraryContextMarkdown } from './libraryContext'
import {
  archiveLibraryDocument, assetUrl, CLIENT_ASSET_NAMESPACE, isSinglePathSegment, LIBRARY_ASSET_NAMESPACE, readLibraryImageFile, resolveContainedDirectory,
  resolveContainedFile, safeLibraryFileName, writeContentAddressedRaster, type LibraryBucket
} from './libraryFiles'
import { createDefaultSettings, createSeedClients, createSeedProjects } from './seed'

interface PersistedData {
  version: number
  clients: ClientProfile[]
  projects: Project[]
  settings: AISettings
  recentRuns: AgentRunRecord[]
  agentThreads: AgentThread[]
  libraryItems: LibraryItem[]
}

const dated = { createdAt: z.string(), updatedAt: z.string() }
const storedClientSchema: z.ZodType<ClientProfile, z.ZodTypeDef, unknown> = ClientProfileSchema

const storedProjectSchema = z.object({
  ...dated, id: z.string().min(1), name: z.string(), clientId: z.string(),
  slug: z.string().refine((slug) => isSinglePathSegment(slug) && !slug.startsWith('__')),
  eventType: EventTypeSchema, stage: z.enum(['brief', 'strategy', 'execution']),
  city: z.string(), targetDate: z.string(), venueType: z.string(),
  budgetMin: z.number().finite(), budgetMax: z.number().finite(), venueAreaSqm: z.number().finite(),
  brief: z.object({
    rawText: z.string(), privateNotes: z.string(), isAligned: z.boolean(), alignedAt: z.string().optional(),
    decoded: DecodedBriefSchema.nullable(),
    alignmentQuestions: z.array(AlignmentQuestionSchema),
    attachments: z.array(z.object({
      id: z.string(), name: z.string(), path: z.string(), ext: z.string(), addedAt: z.string()
    }))
  }),
  strategies: z.array(StrategyDirectionSchema),
  mindmap: z.object({ nodes: z.array(z.object({
    id: z.string(), parentId: z.string().nullable(), title: z.string(), detail: z.string(),
    category: z.enum(['root', 'insight', 'zone', 'mechanic', 'material', 'viral']),
    sourceDirectionId: z.string().optional(), costTag: z.string().optional(), adopted: z.boolean()
  })) }),
  references: z.array(ReferenceItemSchema),
  deckSlides: z.array(DeckSlideSchema),
  execution: z.object({
    materials: z.array(MaterialItemSchema), budgetItems: z.array(BudgetItemSchema),
    milestones: z.array(TimelineMilestoneSchema), summaryNotes: z.string(),
    generatedFromDirectionId: z.string().optional(), updatedAt: z.string().optional()
  })
})

function slugify(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return cleaned || `project-${Date.now()}`
}

function normalizedSourceUrl(value: string, includeHome = true): string {
  try {
    const url = parsePublicHttpUrl(value)
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|igshid|mc_cid|mc_eid)$/i.test(key)) url.searchParams.delete(key)
    }
    if (!includeHome && url.pathname === '/' && !url.search) return ''
    url.searchParams.sort()
    return url.href
  } catch {
    return ''
  }
}

async function prepareWebCapture(url: string, coverBytes?: Uint8Array, fetchCover = true) {
  const { preview, cover } = await captureWebUrl(url)
  const remoteImageUrl = preview.remoteImageUrl
  preview.remoteImageUrl = ''
  if (coverBytes) return { preview, cover: Buffer.from(coverBytes) }
  if (!fetchCover || !remoteImageUrl) return { preview }
  if (cover) return { preview: { ...preview, remoteImageUrl }, cover }
  try {
    const origin = new URL(preview.finalUrl || url).origin
    const downloaded = await downloadSafeCoverImage(remoteImageUrl, origin)
    return { preview: { ...preview, remoteImageUrl }, cover: downloaded.buffer }
  } catch {
    preview.status = 'degraded'
    preview.reasonCode = 'COVER_DOWNLOAD_FAILED'
    preview.note = '已读取网页信息，但无法缓存封面。可手动添加图片。'
    return { preview }
  }
}

function writeTextAtomically(filePath: string, text: string): void {
  const temp = `${filePath}.${randomUUID()}.tmp`
  const fd = fs.openSync(temp, 'wx')
  try {
    try {
      fs.writeFileSync(fd, text, 'utf-8')
    } finally {
      fs.closeSync(fd)
    }
    fs.renameSync(temp, filePath)
  } finally {
    fs.rmSync(temp, { force: true })
  }
}

function writeTextIfChanged(filePath: string, text: string): void {
  if (fs.lstatSync(filePath, { throwIfNoEntry: false })?.isFile() && fs.readFileSync(filePath, 'utf-8') === text) return
  writeTextAtomically(filePath, text)
}

export class LocalWorkspaceStore {
  private readonly dataDir: string
  private readonly storeFile: string
  private readonly projectsRootDir: string
  private readonly pendingLibraryDocuments = new Map<string, number>()
  private readonly refetchSeqMap = new Map<string, {
    requested: number; applied: number; reasonCode: WebClipResult['reasonCode']
  }>()
  private state: PersistedData

  constructor(baseDir: string) {
    this.dataDir = path.join(baseDir, 'ae-studio-data')
    this.storeFile = path.join(this.dataDir, 'workspace.json')
    this.projectsRootDir = path.join(this.dataDir, 'projects')

    fs.mkdirSync(this.dataDir, { recursive: true })
    fs.mkdirSync(this.projectsRootDir, { recursive: true })

    fs.mkdirSync(path.join(this.dataDir, 'library'), { recursive: true })
    fs.mkdirSync(path.join(this.dataDir, 'clients', 'media'), { recursive: true })
    fs.mkdirSync(path.join(this.dataDir, 'clients', 'context'), { recursive: true })
    const libraryRoot = this.getLibraryFolderPath()
    for (const bucket of ['media', 'files'] as const) fs.mkdirSync(path.join(libraryRoot, bucket), { recursive: true })
    this.cleanupOldLibraryTemps()
    this.state = this.loadOrSeed()
    this.syncAllProjectContexts()
  }

  private loadOrSeed(): PersistedData {
    if (fs.existsSync(this.storeFile)) {
      let restored: PersistedData | undefined
      let migrate = false
      try {
        const raw = fs.readFileSync(this.storeFile, 'utf-8')
        const parsed = JSON.parse(raw) as PersistedData
        if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.clients)) {
          throw new Error('workspace.json 工作区结构无效')
        }
        const projects = parsed.projects.flatMap((project) => {
          const result = storedProjectSchema.safeParse(project)
          return result.success ? [result.data] : []
        })
        const clients = parsed.clients.flatMap((client) => {
          const result = storedClientSchema.safeParse(client)
          return result.success ? [this.hydrateClient(result.data)] : []
        })
        const recovered = projects.length !== parsed.projects.length || clients.length !== parsed.clients.length
        if (recovered) this.backupCorruptWorkspace('已跳过损坏的项目或客户记录')
        const defaults = createDefaultSettings()
        const hasPersistedOnboardingFlag =
          typeof parsed.settings?.onboardingCompleted === 'boolean'
        parsed.settings = {
          ...defaults,
          ...(parsed.settings ?? {}),
          onboardingCompleted: hasPersistedOnboardingFlag
            ? parsed.settings.onboardingCompleted
            : true,
          providers: { ...defaults.providers, ...parsed.settings?.providers },
          routing: { ...defaults.routing, ...parsed.settings?.routing }
        }
        parsed.recentRuns = Array.isArray(parsed.recentRuns) ? parsed.recentRuns : []
        parsed.agentThreads = (Array.isArray(parsed.agentThreads) ? parsed.agentThreads : [])
          .flatMap((thread) => {
            const result = AgentThreadSchema.safeParse(thread)
            return result.success ? [result.data] : []
          })
          .slice(0, 50)
        parsed.libraryItems = (Array.isArray(parsed.libraryItems) ? parsed.libraryItems : []).flatMap((item, index) => {
          const result = LibraryItemSchema.safeParse(item)
          if (!result.success) {
            console.warn(`已跳过损坏的资产库条目（索引 ${index}）`, result.error.issues)
            return []
          }
          return [this.hydrateLibraryItem(result.data)]
        })
        migrate = parsed.version !== 2 || recovered
        restored = { ...parsed, projects, clients, version: 2 }
      } catch (error) {
        this.backupCorruptWorkspace('工作区结构无效，将恢复示例数据', error)
      }
      if (restored) {
        if (migrate) this.writeAtomic(restored)
        return restored
      }
    }

    const seeded: PersistedData = {
      version: 2,
      clients: createSeedClients(),
      projects: createSeedProjects(),
      settings: createDefaultSettings(),
      recentRuns: [],
      agentThreads: [],
      libraryItems: []
    }
    this.writeAtomic(seeded)
    return seeded
  }

  private backupCorruptWorkspace(message: string, error?: unknown): void {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backup = path.join(this.dataDir, `workspace.corrupt-${timestamp}-${randomUUID()}.json`)
    fs.copyFileSync(this.storeFile, backup, fs.constants.COPYFILE_EXCL)
    console.warn(message, backup, error)
  }

  private writeAtomic(data: PersistedData): void {
    writeTextAtomically(this.storeFile, JSON.stringify(data, null, 2))
  }

  private persist(): void {
    this.writeAtomic(this.state)
  }

  private commit(next: PersistedData): void {
    this.writeAtomic(next)
    this.state = next
  }

  public getDataDir(): string {
    return this.dataDir
  }

  public syncGlobalAgentWorkspaceDir(): string {
    const dir = path.join(this.dataDir, 'agent-workspace')
    const ctxDir = path.join(dir, '.ae-context')
    fs.mkdirSync(ctxDir, { recursive: true })
    const clientMap = new Map(this.state.clients.map((c) => [c.id, c.name]))
    const lines = [
      '# AE Studio 全局工作空间索引（只读快照）',
      '',
      '> 本文件由 AE Studio 主进程自动同步，仅供阅读；请勿直接编辑本地存储文件，应通过 `ae-actions` 应用工具执行所有数据读写。',
      '',
      `## 客户档案（${this.state.clients.length}）`,
      ...(this.state.clients.length > 0
        ? this.state.clients.map(
            (c) => `- \`${c.id}\` | **${c.name}** | ${c.industry} | 调性：${c.brandTone.join('、') || '无'}`
          )
        : ['- （暂无客户）']),
      '',
      `## 活动项目（${this.state.projects.length}）`,
      ...(this.state.projects.length > 0
        ? this.state.projects.map(
            (p) =>
              `- \`${p.id}\` | **${p.name}** | 客户：${clientMap.get(p.clientId) || '未关联'} | ${EVENT_DOMAIN_PRESETS[p.eventType].shortLabel} | ${p.city} | ${p.venueAreaSqm}㎡ | ¥${(p.budgetMin / 10000).toFixed(0)}-${(p.budgetMax / 10000).toFixed(0)}万 | 阶段：${p.stage}`
          )
        : ['- （暂无项目）']),
      '',
      `## 个人灵感资产库（${this.state.libraryItems.length}）`,
      ...(this.state.libraryItems.length > 0
        ? this.state.libraryItems.slice(0, 20).map(
            (i) => `- \`${i.id}\` | ${i.title} | ${i.category} | ${i.kind}${i.isStarred ? ' | ★' : ''}`
          )
        : ['- （暂无资产）'])
    ]
    writeTextIfChanged(path.join(ctxDir, 'workspace-index.md'), lines.join('\n'))
    return dir
  }

  public getProjectWorkspaceDir(projectId: string): string {
    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) throw new Error('未找到项目')
    const slug = project.slug
    if (!isSinglePathSegment(slug) || slug.startsWith('__')) throw new Error('项目目录名称无效')
    const root = resolveContainedDirectory(this.dataDir, 'projects')
    if (!root) throw new Error('找不到项目根目录')
    fs.mkdirSync(path.join(root, slug), { recursive: true })
    const dir = resolveContainedDirectory(root, slug)
    if (!dir) throw new Error('项目目录超出工作区')
    for (const folder of ['.ae-context', 'brief', 'assets', 'exports']) {
      fs.mkdirSync(path.join(dir, folder), { recursive: true })
      if (!resolveContainedDirectory(dir, folder)) throw new Error('项目子目录超出工作区')
    }
    return dir
  }

  public getProjectAssetsDir(projectId: string): string {
    const dir = path.join(this.getProjectWorkspaceDir(projectId), 'assets')
    fs.mkdirSync(dir, { recursive: true })
    return dir
  }

  public resolveAssetFilePath(slug: string, fileName: string): string | null {
    if (!isSinglePathSegment(slug) || !safeLibraryFileName('media', fileName)) return null
    if (slug === LIBRARY_ASSET_NAMESPACE) return this.resolveLibraryFile('media', fileName)
    if (slug === CLIENT_ASSET_NAMESPACE) return this.resolveClientMediaFile(fileName)
    if (slug.startsWith('__') || !this.state.projects.some((project) => project.slug === slug)) return null
    const root = resolveContainedDirectory(this.dataDir, 'projects')
    const projectDir = root && resolveContainedDirectory(root, slug)
    const assetsDir = projectDir && resolveContainedDirectory(projectDir, 'assets')
    return assetsDir ? resolveContainedFile(assetsDir, fileName) : null
  }

  private getClientMediaDir(): string {
    const clientsDir = resolveContainedDirectory(this.dataDir, 'clients')
    if (!clientsDir) throw new Error('客户数据目录超出工作区')
    const mediaDir = resolveContainedDirectory(clientsDir, 'media')
    if (!mediaDir) throw new Error('客户媒体目录超出工作区')
    return mediaDir
  }

  private resolveClientMediaFile(fileName: string): string | null {
    if (!safeLibraryFileName('media', fileName)) return null
    try {
      return resolveContainedFile(this.getClientMediaDir(), fileName)
    } catch {
      return null
    }
  }

  private hydrateClient(client: ClientProfile): ClientProfile {
    return {
      ...client,
      pastCases: client.pastCases.map((entry) => {
        const coverPath = entry.coverFileName ? this.resolveClientMediaFile(entry.coverFileName) : null
        return {
          ...entry,
          coverFileName: coverPath ? entry.coverFileName : '',
          localAssetUrl: coverPath ? assetUrl(CLIENT_ASSET_NAMESPACE, entry.coverFileName) : '',
          localImagePath: coverPath ?? ''
        }
      })
    }
  }

  private cleanupUnreferencedClientMedia(fileName: string): void {
    if (!fileName || !safeLibraryFileName('media', fileName)) return
    const referenced = this.state.clients.some((client) =>
      client.pastCases.some((entry) => entry.coverFileName === fileName)
    )
    if (referenced) return
    try {
      fs.unlinkSync(path.join(this.getClientMediaDir(), fileName))
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT' && code !== 'EBUSY') {
        console.warn('无法清理未引用的客户案例图片', fileName, error)
      }
    }
  }

  public saveClientMediaBuffer(buffer: Buffer): {
    coverFileName: string
    localAssetUrl: string
    localImagePath: string
  } {
    if (buffer.length > MAX_RASTER_BYTES) throw new Error('图片大于 10 MB')
    const detected = sniffRasterImage(buffer)
    if (!detected) throw new Error('只支持 PNG、JPEG、WebP 或 GIF 图片')
    const saved = writeContentAddressedRaster(this.getClientMediaDir(), detected.ext, buffer)
    return {
      coverFileName: saved.fileName,
      localAssetUrl: assetUrl(CLIENT_ASSET_NAMESPACE, saved.fileName),
      localImagePath: saved.filePath
    }
  }

  public async fetchClientCaseUrl(url: string): Promise<ClientCaseUrlFetchResult> {
    const { preview, cover } = await prepareWebCapture(url)
    if (cover) {
      try {
        const saved = this.saveClientMediaBuffer(cover)
        return {
          preview: { ...preview, coverCached: true },
          ...saved
        }
      } catch {
        // Return metadata even if cover couldn't be cached as raster
      }
    }
    return {
      preview: { ...preview, coverCached: false },
      coverFileName: '',
      localAssetUrl: '',
      localImagePath: ''
    }
  }

  public renderClientMarkdown(clientId: string): string {
    const client = this.getClient(clientId)
    if (!client) throw new Error('未找到客户档案')
    return renderClientDossierMarkdown(client, this.state.projects, this.state.libraryItems)
  }

  public syncClientContextWorkspace(clientId: string): string {
    const client = this.getClient(clientId)
    if (!client) throw new Error('未找到客户档案')
    const clientsDir = resolveContainedDirectory(this.dataDir, 'clients')
    const ctxDir = clientsDir && resolveContainedDirectory(clientsDir, 'context')
    if (!ctxDir) throw new Error('客户上下文目录无效')
    const safeId = client.id.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 64) || 'client'
    const dossierMd = renderClientDossierMarkdown(client, this.state.projects, this.state.libraryItems)
    writeTextIfChanged(path.join(ctxDir, `${safeId}-dossier.md`), dossierMd)
    return ctxDir
  }

  public syncProjectContextFiles(projectId: string): string {
    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) return this.projectsRootDir

    const dir = this.getProjectWorkspaceDir(projectId)
    const ctxDir = path.join(dir, '.ae-context')
    const client = this.state.clients.find((c) => c.id === project.clientId)
    const preset = EVENT_DOMAIN_PRESETS[project.eventType]

    const clientMd = client
      ? renderClientDossierMarkdown(client, this.state.projects, this.state.libraryItems)
      : '# 客户档案：未关联客户'

    const presetMd = [
      `# 垂直场景预设：${preset.label}`,
      `> ${preset.tagline}`,
      '',
      '## 核心关注点',
      ...preset.coreFocus.map((c) => `- ${c}`),
      '',
      '## 高频踩坑风险',
      ...preset.criticalRisks.map((r) => `- ${r}`),
      '',
      '## 策略指令准则',
      preset.promptGuidelines
    ].join('\n')

    const alignedLines = [
      `# 项目 Brief 与对齐快照：${project.name}`,
      `- **活动类型**：${preset.label}`,
      `- **城市/场地**：${project.city}（${project.venueType}，约 ${project.venueAreaSqm}㎡）`,
      `- **目标时间**：${project.targetDate}`,
      `- **预算区间**：¥${project.budgetMin.toLocaleString()} ~ ¥${project.budgetMax.toLocaleString()}`,
      '',
      '## 原始 Brief 内容',
      project.brief.rawText || '（暂无原始文本）',
      '',
      '## 人机对齐确认信息',
      ...project.brief.alignmentQuestions.map((q) => {
        const ans = [...q.selectedOptions, q.customAnswer].filter(Boolean).join('；')
        return `- **${q.category}｜${q.question}**\n  回答：${ans || '（待补充）'} [${q.status}]`
      }),
      '',
      '## AE 私下补充上下文',
      project.brief.privateNotes || '（无）'
    ].join('\n')

    writeTextIfChanged(path.join(ctxDir, 'client-brain.md'), clientMd)
    writeTextIfChanged(path.join(ctxDir, 'domain-preset.md'), presetMd)
    writeTextIfChanged(path.join(ctxDir, 'aligned-brief.md'), alignedLines)
    writeTextIfChanged(
      path.join(ctxDir, 'library-refs.md'),
      renderProjectLibraryContextMarkdown(project, client, this.state.libraryItems, referencedLibraryIds(this.state.projects))
    )

    return dir
  }

  private syncAllProjectContexts(): void {
    this.syncAffectedProjectContexts(this.state.projects.map((project) => project.id), [])
  }

  public getSnapshot(): WorkspaceStateSnapshot {
    return {
      clients: this.state.clients,
      projects: this.state.projects,
      libraryItems: this.state.libraryItems,
      settings: this.state.settings,
      recentRuns: this.state.recentRuns.slice(0, 30),
      agentThreads: this.state.agentThreads.slice(0, 50),
      dataDir: this.dataDir
    }
  }

  public saveAgentThread(thread: AgentThread): AgentThread {
    const parsed = AgentThreadSchema.parse(thread)
    const remaining = this.state.agentThreads.filter((t) => t.id !== parsed.id)
    const next = [parsed, ...remaining]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 50)
    this.commit({
      ...this.state,
      agentThreads: next
    })
    return parsed
  }

  public deleteAgentThread(threadId: string): void {
    const next = this.state.agentThreads.filter((t) => t.id !== threadId)
    if (next.length === this.state.agentThreads.length) return
    this.commit({
      ...this.state,
      agentThreads: next
    })
  }

  public getClient(clientId: string): ClientProfile | undefined {
    return this.state.clients.find((c) => c.id === clientId)
  }

  public saveClient(client: ClientProfile): ClientProfile {
    const now = new Date().toISOString()
    const previous = this.getClient(client.id)
    const parsed = ClientProfileSchema.parse({
      ...client,
      id: client.id || `client-${Date.now()}`,
      createdAt: client.createdAt || previous?.createdAt || now,
      updatedAt: now
    })
    const next = this.hydrateClient(parsed)
    const idx = this.state.clients.findIndex((c) => c.id === next.id)
    if (idx >= 0) {
      this.state.clients[idx] = next
    } else {
      this.state.clients.unshift(next)
    }
    this.persist()
    if (previous) {
      const retainedCovers = new Set(next.pastCases.map((c) => c.coverFileName).filter(Boolean))
      for (const oldCase of previous.pastCases) {
        if (oldCase.coverFileName && !retainedCovers.has(oldCase.coverFileName)) {
          this.cleanupUnreferencedClientMedia(oldCase.coverFileName)
        }
      }
    }
    this.syncAffectedProjectContexts([], [next.id])
    return next
  }

  public deleteClient(clientId: string): void {
    const previous = this.getClient(clientId)
    const projects = this.state.projects.filter((project) => project.clientId === clientId)
    const affectedItems = this.state.libraryItems.filter((item) => item.linkedClientIds.includes(clientId))
    this.commit({
      ...this.state,
      clients: this.state.clients.filter((client) => client.id !== clientId),
      projects: this.state.projects.map((project) => project.clientId === clientId ? { ...project, clientId: '' } : project),
      libraryItems: this.state.libraryItems.map((item) => item.linkedClientIds.includes(clientId)
        ? { ...item, linkedClientIds: item.linkedClientIds.filter((id) => id !== clientId) }
        : item)
    })
    if (previous) {
      for (const entry of previous.pastCases) {
        if (entry.coverFileName) this.cleanupUnreferencedClientMedia(entry.coverFileName)
      }
    }
    this.syncLibraryItemContexts(
      [...affectedItems, ...affectedItems.flatMap((item) => this.getLibraryItem(item.id) ?? [])],
      projects.map((project) => project.id)
    )
  }

  public getProject(projectId: string): Project | undefined {
    return this.state.projects.find((p) => p.id === projectId)
  }

  public createProject(input: CreateProjectInput): Project {
    const now = new Date().toISOString()
    const uuid = randomUUID()
    const id = `proj-${uuid}`
    const slug = `${slugify(input.name)}-${uuid.slice(0, 8)}`
    if (slug.startsWith('__')) throw new Error('项目目录名称使用了保留前缀')

    const project: Project = {
      id,
      slug,
      clientId: input.clientId,
      name: input.name.trim() || '未命名线下活动',
      eventType: input.eventType,
      stage: 'brief',
      city: input.city || '上海',
      targetDate: input.targetDate || '',
      budgetMin: input.budgetMin || 200000,
      budgetMax: input.budgetMax || 350000,
      venueType: input.venueType || '商圈中庭',
      venueAreaSqm: input.venueAreaSqm || 50,
      brief: {
        rawText: input.rawBriefText || '',
        attachments: [],
        decoded: null,
        alignmentQuestions: [],
        privateNotes: '',
        isAligned: false
      },
      strategies: [],
      mindmap: { nodes: [] },
      references: [],
      deckSlides: [],
      execution: {
        materials: [],
        budgetItems: [],
        milestones: [],
        summaryNotes: ''
      },
      createdAt: now,
      updatedAt: now
    }

    this.state.projects.unshift(project)
    this.persist()
    this.syncProjectContextFiles(project.id)
    return project
  }

  public updateProject(project: Project): Project {
    const current = this.getProject(project.id)
    const slug = current?.slug ?? project.slug
    if (!isSinglePathSegment(slug) || slug.startsWith('__') ||
        (!current && this.state.projects.some((entry) => entry.slug === slug))) {
      throw new Error('项目目录名称无效或已被使用')
    }
    const next: Project = {
      ...project,
      slug,
      clientId: this.getClient(project.clientId) ? project.clientId : '',
      references: project.references.map((reference) => reference.libraryItemId && !this.getLibraryItem(reference.libraryItemId)
        ? { ...reference, libraryItemId: undefined }
        : reference),
      updatedAt: new Date().toISOString()
    }
    const remainingLinks = new Set(next.references.map((reference) => reference.libraryItemId))
    const precedingLinks = new Set(current?.references.map((reference) => reference.libraryItemId))
    const removedLinks = new Set(current?.references.flatMap(({ libraryItemId }) =>
      libraryItemId && !remainingLinks.has(libraryItemId) ? [libraryItemId] : []))
    const addedLinks = new Set(next.references.flatMap(({ libraryItemId }) =>
      libraryItemId && !precedingLinks.has(libraryItemId) ? [libraryItemId] : []))
    const affected: LibraryItem[] = []
    const libraryItems = this.state.libraryItems.map((item) => {
      if (addedLinks.has(item.id)) affected.push(item)
      if (!removedLinks.has(item.id)) return item
      const updated = { ...item, linkedProjectIds: item.linkedProjectIds.filter((id) => id !== project.id) }
      affected.push(item, updated)
      return updated
    })
    this.commit({
      ...this.state,
      projects: current ? this.state.projects.map((entry) => entry.id === next.id ? next : entry)
        : [next, ...this.state.projects],
      libraryItems
    })
    this.syncLibraryItemContexts(affected, [next.id])
    return next
  }

  public deleteProject(projectId: string): void {
    const referencedIds = referencedLibraryIds(this.state.projects.filter(({ id }) => id === projectId))
    const affectedItems = this.state.libraryItems.filter((item) => item.linkedProjectIds.includes(projectId) || referencedIds.has(item.id))
    this.commit({
      ...this.state,
      projects: this.state.projects.filter((project) => project.id !== projectId),
      libraryItems: this.state.libraryItems.map((item) => item.linkedProjectIds.includes(projectId)
        ? { ...item, linkedProjectIds: item.linkedProjectIds.filter((id) => id !== projectId) }
        : item)
    })
    this.syncLibraryItemContexts([
      ...affectedItems, ...affectedItems.flatMap((item) => this.getLibraryItem(item.id) ?? [])
    ])
  }

  public getLibraryFolderPath(): string {
    const root = resolveContainedDirectory(this.dataDir, 'library')
    if (!root) throw new Error('资产库目录超出工作区')
    return root
  }

  private getLibraryBucketDir(bucket: LibraryBucket): string {
    const directory = resolveContainedDirectory(this.getLibraryFolderPath(), bucket)
    if (!directory) throw new Error('资产存储目录超出工作区')
    return directory
  }

  private cleanupOldLibraryTemps(): void {
    const cutoff = Date.now() - 60 * 60 * 1000
    for (const dir of [this.getLibraryFolderPath(), this.getLibraryBucketDir('media'), this.getLibraryBucketDir('files')]) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.tmp')) continue
        try {
          const filePath = path.join(dir, entry.name)
          if (fs.lstatSync(filePath).mtimeMs < cutoff) fs.rmSync(filePath, { force: true })
        } catch (error) {
          console.warn('无法清理资产库临时文件', entry.name, error)
        }
      }
    }
  }

  private resolveLibraryFile(bucket: LibraryBucket, fileName: string): string | null {
    if (!safeLibraryFileName(bucket, fileName)) return null
    try {
      return resolveContainedFile(this.getLibraryBucketDir(bucket), fileName)
    } catch {
      return null
    }
  }

  private hydrateLibraryItem(item: LibraryItem): LibraryItem {
    const coverPath = this.resolveLibraryFile('media', item.coverFileName)
    const attachment = item.attachment
    return {
      ...item,
      coverFileName: coverPath ? item.coverFileName : '',
      imageUrl: coverPath ? item.imageUrl : '',
      localAssetUrl: coverPath ? assetUrl(LIBRARY_ASSET_NAMESPACE, item.coverFileName) : '',
      localImagePath: coverPath ?? '',
      attachment: attachment ? {
        ...attachment,
        localFilePath: this.resolveLibraryFile(attachment.storageBucket, attachment.storedFileName) ?? ''
      } : undefined
    }
  }

  private writeLibraryMediaBuffer(buffer: Buffer, ext: string) {
    return writeContentAddressedRaster(this.getLibraryBucketDir('media'), ext, buffer)
  }

  private saveRaster(buffer: Buffer) {
    if (buffer.length > MAX_RASTER_BYTES) throw new Error('图片大于 10 MB')
    const detected = sniffRasterImage(buffer)
    if (!detected) throw new Error('只支持 PNG、JPEG、WebP 或 GIF 图片')
    return { ...this.writeLibraryMediaBuffer(buffer, detected.ext), ...detected }
  }

  private cleanupUnreferencedLibraryFile(bucket: LibraryBucket, fileName: string): void {
    if (!safeLibraryFileName(bucket, fileName) ||
        (bucket === 'files' && this.pendingLibraryDocuments.has(fileName))) return
    const referenced = this.state.libraryItems.some((item) =>
      (bucket === 'media' && item.coverFileName === fileName) ||
      (item.attachment?.storageBucket === bucket && item.attachment.storedFileName === fileName)
    )
    if (referenced) return
    try {
      // Remove the directory entry, never the target of a symlink.
      fs.unlinkSync(path.join(this.getLibraryBucketDir(bucket), fileName))
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT' && code !== 'EBUSY') console.warn('无法清理未引用的资产文件', fileName, error)
    }
  }

  public syncAffectedProjectContexts(projectIds: Iterable<string>, clientIds: Iterable<string>): void {
    const projects = new Set(projectIds)
    const clients = new Set(clientIds)
    for (const project of this.state.projects) {
      if (!projects.has(project.id) && !clients.has(project.clientId)) continue
      try {
        this.syncProjectContextFiles(project.id)
      } catch (error) {
        console.warn('无法同步项目上下文', project.id, error)
      }
    }
  }

  private syncLibraryItemContexts(items: LibraryItem[], extraProjectIds: string[] = []): void {
    const ids = new Set(items.map((item) => item.id))
    const projects = new Set([...extraProjectIds, ...items.flatMap((item) => item.linkedProjectIds)])
    const clients = new Set(items.flatMap((item) => item.linkedClientIds))
    // Unlinked starred items could have been featured before the change.
    const potentiallyFeatured = items.filter((item) => item.isStarred && !item.linkedProjectIds.length && !item.linkedClientIds.length)
    for (const project of this.state.projects) {
      if (potentiallyFeatured.some((item) => !item.eventTypes.length || item.eventTypes.includes(project.eventType)) ||
          project.references.some((reference) => reference.libraryItemId && ids.has(reference.libraryItemId))) {
        projects.add(project.id)
      }
    }
    this.syncAffectedProjectContexts(projects, clients)
  }

  public listLibraryItems(): LibraryItem[] {
    return this.state.libraryItems
  }

  public getLibraryItem(id: string): LibraryItem | undefined {
    return this.state.libraryItems.find((item) => item.id === id)
  }

  private requireLibraryItem(id: string): LibraryItem {
    const item = this.getLibraryItem(id)
    if (!item) throw new Error('未找到资产库条目')
    return item
  }

  private newLibraryItem(input: Pick<LibraryItem, 'kind' | 'title'> & Partial<LibraryItem>): LibraryItem {
    const now = new Date().toISOString()
    return LibraryItemSchema.parse({ ...input, id: randomUUID(), createdAt: now, updatedAt: now })
  }

  private commitLibraryItem(input: LibraryItem, project?: Project): LibraryItem {
    const before = this.getLibraryItem(input.id)
    const item = this.hydrateLibraryItem(LibraryItemSchema.parse({
      ...input,
      linkedClientIds: [...new Set(input.linkedClientIds)].filter((id) => Boolean(this.getClient(id))),
      linkedProjectIds: [...new Set(input.linkedProjectIds)].filter((id) => Boolean(this.getProject(id))),
      updatedAt: new Date(Math.max(Date.now(), (Date.parse(before?.updatedAt ?? '') || 0) + 1)).toISOString()
    }))
    if (before && isDeepStrictEqual(before, { ...item, updatedAt: before.updatedAt }) &&
        (!project || this.getProject(project.id) === project)) return before
    const libraryItems = before
      ? this.state.libraryItems.map((entry) => entry.id === item.id ? item : entry)
      : [item, ...this.state.libraryItems]
    const removedProjectIds = new Set(before?.linkedProjectIds.filter((id) => !item.linkedProjectIds.includes(id)))
    const projects = this.state.projects.map((entry) => {
      if (entry.id === project?.id) return project
      if (!removedProjectIds.has(entry.id) || !entry.references.some((ref) => ref.libraryItemId === item.id)) return entry
      return {
        ...entry,
        references: entry.references.map((ref) => ref.libraryItemId === item.id ? { ...ref, libraryItemId: undefined } : ref)
      }
    })

    this.commit({ ...this.state, libraryItems, projects })
    if (before?.coverFileName && before.coverFileName !== item.coverFileName) {
      this.cleanupUnreferencedLibraryFile('media', before.coverFileName)
    }
    this.syncLibraryItemContexts(before ? [before, item] : [item], [...removedProjectIds, ...(project ? [project.id] : [])])
    return item
  }

  public saveLibraryItem(input: SaveLibraryItemInput): LibraryItem {
    const { id, ...fields } = SaveLibraryItemInputSchema.parse(input)
    if (id) {
      const current = this.requireLibraryItem(id)
      const definedFields = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as typeof fields
      delete definedFields.kind
      // Capture operations establish the origin of a cached cover.
      if (definedFields.imageUrl) delete definedFields.imageUrl
      return this.commitLibraryItem({ ...current, ...definedFields })
    }
    return this.commitLibraryItem(this.newLibraryItem({ ...fields, kind: fields.kind ?? 'note', title: fields.title! }))
  }

  public deleteLibraryItem(itemId: string): void {
    const before = this.getLibraryItem(itemId)
    if (!before) return
    const affected: string[] = []
    const projects = this.state.projects.map((project) => {
      if (!project.references.some((ref) => ref.libraryItemId === itemId)) return project
      affected.push(project.id)
      return {
        ...project,
        references: project.references.map((ref) => ref.libraryItemId === itemId ? { ...ref, libraryItemId: undefined } : ref)
      }
    })
    this.commit({ ...this.state, projects, libraryItems: this.state.libraryItems.filter((item) => item.id !== itemId) })
    this.refetchSeqMap.delete(itemId)
    this.cleanupUnreferencedLibraryFile('media', before.coverFileName)
    if (before.attachment) this.cleanupUnreferencedLibraryFile(before.attachment.storageBucket, before.attachment.storedFileName)
    this.syncLibraryItemContexts([before], affected)
  }

  public addLibraryThought(itemId: string, content: string): LibraryItem {
    const item = this.requireLibraryItem(itemId)
    const now = new Date().toISOString()
    const thought = { id: randomUUID(), content: content.trim(), createdAt: now, updatedAt: now }
    return this.commitLibraryItem({ ...item, thoughtLog: [...item.thoughtLog, thought] })
  }

  public updateLibraryThought(itemId: string, thoughtId: string, content: string): LibraryItem {
    const item = this.requireLibraryItem(itemId)
    if (!item.thoughtLog.some((thought) => thought.id === thoughtId)) throw new Error('未找到资产想法')
    const thoughtLog = item.thoughtLog.map((thought) => thought.id === thoughtId
      ? { ...thought, content: content.trim(), updatedAt: new Date().toISOString() }
      : thought)
    return this.commitLibraryItem({ ...item, thoughtLog })
  }

  public deleteLibraryThought(itemId: string, thoughtId: string): LibraryItem {
    const item = this.requireLibraryItem(itemId)
    return this.commitLibraryItem({ ...item, thoughtLog: item.thoughtLog.filter((thought) => thought.id !== thoughtId) })
  }

  private findLibraryItemByUrl(url: string, includeHome = true): LibraryItem | undefined {
    const key = normalizedSourceUrl(url, includeHome)
    return key ? this.state.libraryItems.find((item) => normalizedSourceUrl(item.sourceUrl, includeHome) === key) : undefined
  }

  private commitWebCapture(item: LibraryItem, preview: WebClipResult, cover?: Buffer) {
    const fileName = cover ? this.saveRaster(cover).fileName : ''
    try {
      const result = this.commitLibraryItem({
        ...item,
        webFetchStatus: preview.status,
        webFetchNote: preview.note.slice(0, 300),
        fetchedAt: new Date().toISOString(),
        coverFileName: fileName || item.coverFileName,
        imageUrl: fileName ? preview.remoteImageUrl : item.localAssetUrl ? item.imageUrl : ''
      })
      return { item: result, preview: { ...preview, coverCached: Boolean(fileName && result.localAssetUrl) } }
    } finally {
      if (fileName) this.cleanupUnreferencedLibraryFile('media', fileName)
    }
  }

  public async createLibraryItemFromUrl(input: CreateLibraryFromUrlInput) {
    const url = parsePublicHttpUrl(input.url).href
    const existing = () => input.forceCreate ? undefined : this.findLibraryItemByUrl(url)
    const duplicate = existing()
    if (duplicate) return { item: duplicate, deduplicated: true as const }
    const { preview, cover } = await prepareWebCapture(url, input.coverBytes)
    const latest = existing() ?? (!input.forceCreate && preview.finalUrl ? this.findLibraryItemByUrl(preview.finalUrl) : undefined)
    if (latest) return { item: latest, deduplicated: true as const }

    const item = this.newLibraryItem({
      ...input.defaults,
      kind: preview.detectedKind,
      captureSource: 'web_clip',
      title: input.title?.trim() || preview.title,
      description: input.description ?? preview.description,
      sourceName: input.sourceName ?? preview.sourceName,
      sourceUrl: url
    })
    return this.commitWebCapture(item, preview, cover)
  }

  public async refetchLibraryItemUrl(itemId: string, overwriteText = false) {
    const before = this.requireLibraryItem(itemId)
    if (!before.sourceUrl) throw new Error('该资产没有来源链接')
    const replaceCover = overwriteText || !before.coverFileName
    const sequence = this.refetchSeqMap.get(itemId) ?? { requested: 0, applied: 0, reasonCode: 'OK' as const }
    this.refetchSeqMap.set(itemId, sequence)
    const request = ++sequence.requested
    const { preview, cover } = await prepareWebCapture(before.sourceUrl, undefined, replaceCover)
    const latest = this.requireLibraryItem(itemId)
    if (latest.sourceUrl !== before.sourceUrl) throw new Error('来源链接已更改，请重新抓取')
    if (request < sequence.applied) {
      return {
        item: latest,
        preview: {
          ...preview, status: latest.webFetchStatus === 'none' ? preview.status : latest.webFetchStatus,
          reasonCode: sequence.reasonCode, note: latest.webFetchNote, remoteImageUrl: '', coverCached: false
        }
      }
    }
    const canReplace = preview.status === 'ok' || preview.reasonCode === 'COVER_DOWNLOAD_FAILED'
    const pick = (key: 'title' | 'description' | 'sourceName'): string =>
      canReplace && preview[key] && (!latest[key].trim() || (key === 'title' && overwriteText && before[key] === latest[key]))
        ? preview[key]
        : latest[key]

    const coverUnchanged = latest.coverFileName === before.coverFileName && latest.imageUrl === before.imageUrl
    const applyCover = replaceCover && coverUnchanged
    const result = this.commitWebCapture({
      ...latest,
      title: pick('title'),
      description: pick('description'),
      sourceName: pick('sourceName')
    }, preview, applyCover ? cover : undefined)
    sequence.applied = request
    sequence.reasonCode = preview.reasonCode
    return result
  }

  private findLibraryItemByAttachment(attachment: LibraryAttachment): LibraryItem | undefined {
    return this.state.libraryItems.find((item) => item.attachment?.storageBucket === attachment.storageBucket &&
      item.attachment.sha256 === attachment.sha256)
  }

  private importLibraryRaster(
    buffer: Buffer,
    captureSource: 'file_import' | 'clipboard',
    title: string,
    defaults?: LibraryImportDefaults,
    fileName?: string
  ) {
    const media = this.saveRaster(buffer)
    try {
      const item = this.newLibraryItem({
        ...defaults, kind: 'image', captureSource, title, coverFileName: media.fileName,
        attachment: {
          storageBucket: 'media', storedFileName: media.fileName, originalFileName: fileName || `剪贴板.${media.ext}`,
          ext: media.ext, mimeType: media.mimeType, sha256: media.sha256, sizeBytes: media.sizeBytes,
          localFilePath: '', parseStatus: 'none', parseNote: ''
        }
      })
      const duplicate = this.findLibraryItemByAttachment(item.attachment!)
      if (duplicate) return { item: duplicate, deduplicated: true }
      return { item: this.commitLibraryItem(item), deduplicated: false }
    } finally {
      this.cleanupUnreferencedLibraryFile('media', media.fileName)
    }
  }

  private async importLibraryDocument(
    source: string,
    fileName: string,
    ext: string,
    mimeType: string,
    defaults?: LibraryImportDefaults
  ) {
    const pending = this.pendingLibraryDocuments
    let reservedFileName: string | undefined
    let archived = false
    try {
      const doc = await archiveLibraryDocument(this.getLibraryBucketDir('files'), ext, source, (fileName) => {
        reservedFileName = fileName
        pending.set(fileName, (pending.get(fileName) ?? 0) + 1)
      })
      archived = true
      const attachment: LibraryAttachment = {
        storageBucket: 'files', storedFileName: doc.fileName, originalFileName: fileName, ext, mimeType,
        sha256: doc.sha256, sizeBytes: doc.sizeBytes, localFilePath: '', parseStatus: 'none', parseNote: ''
      }
      const existing = this.findLibraryItemByAttachment(attachment)
      if (existing) return { item: existing, deduplicated: true }
      const { parseStatus, parseNote, excerpt } = await parseLibraryDocument(doc.filePath, fileName, doc.sizeBytes)
      const duplicate = this.findLibraryItemByAttachment(attachment)
      if (duplicate) return { item: duplicate, deduplicated: true }

      const item = this.newLibraryItem({
        ...defaults, kind: 'document', captureSource: 'file_import', title: fileName.slice(0, 200),
        attachment: { ...attachment, parseStatus, parseNote },
        extractedExcerpt: excerpt
      })
      return { item: this.commitLibraryItem(item), deduplicated: false }
    } finally {
      if (reservedFileName) {
        const remaining = (pending.get(reservedFileName) ?? 1) - 1
        if (remaining) pending.set(reservedFileName, remaining)
        else pending.delete(reservedFileName)
        if (archived) this.cleanupUnreferencedLibraryFile('files', reservedFileName)
      }
    }
  }

  public async importLibraryFilePaths(paths: string[], defaults?: LibraryImportDefaults): Promise<ImportLibraryFilesResult> {
    if (paths.length > 50) throw new Error('每次最多导入 50 个文件')
    const result: ImportLibraryFilesResult = { imported: [], deduplicatedIds: [], failed: [] }
    const deduplicatedIds = new Set<string>()
    for (const source of paths) {
      const fileName = path.basename(source).slice(0, 260)
      const ext = path.extname(fileName).toLowerCase()
      const mimeType = LIBRARY_DOCUMENT_MIME_TYPES.get(ext)
      try {
        if (!path.isAbsolute(source)) throw new Error('请选择本地文件的绝对路径')
        const imported = mimeType
          ? await this.importLibraryDocument(source, fileName, ext.slice(1), mimeType, defaults)
          : RASTER_MIME_TYPES.has(ext)
            ? this.importLibraryRaster(readLibraryImageFile(source), 'file_import', fileName.slice(0, 200), defaults, fileName)
            : null
        if (!imported) throw new Error('不支持此文件格式')
        if (imported.deduplicated) deduplicatedIds.add(imported.item.id)
        else result.imported.push(imported.item)
      } catch (error) {
        result.failed.push({ fileName, reason: error instanceof Error ? error.message : '文件导入失败' })
      }
    }
    return {
      ...result,
      imported: result.imported.flatMap((item) => this.getLibraryItem(item.id) ?? []),
      deduplicatedIds: [...deduplicatedIds].filter((id) => this.getLibraryItem(id))
    }
  }

  public importLibraryClipboardImage(buffer: Buffer, title?: string, defaults?: LibraryImportDefaults): LibraryItem {
    return this.importLibraryRaster(buffer, 'clipboard', title?.trim() || '剪贴板图片', defaults).item
  }

  public setLibraryItemCoverBuffer(itemId: string, buffer: Buffer): LibraryItem {
    const latest = this.requireLibraryItem(itemId)
    const media = this.saveRaster(buffer)
    try {
      return this.commitLibraryItem({ ...latest, coverFileName: media.fileName })
    } finally {
      this.cleanupUnreferencedLibraryFile('media', media.fileName)
    }
  }

  private requireProjectReference(projectId: string, referenceId: string): { project: Project; reference: ReferenceItem } {
    const project = this.getProject(projectId)
    const reference = project?.references.find((entry) => entry.id === referenceId)
    if (!project || !reference) throw new Error('未找到项目参考')
    return { project, reference }
  }

  private findPromotedItem(project: Project, reference: ReferenceItem): LibraryItem | undefined {
    return (reference.libraryItemId ? this.getLibraryItem(reference.libraryItemId) : undefined) ??
      this.state.libraryItems.find((item) => item.originRef?.projectId === project.id && item.originRef.referenceId === reference.id) ??
      this.findLibraryItemByUrl(reference.sourceUrl, false)
  }

  private readProjectReferenceCover(project: Project, reference: ReferenceItem): Buffer | undefined {
    const name = reference.localImagePath
      ? path.basename(reference.localImagePath)
      : reference.localAssetUrl.split('/').at(-1)
    if (!name) return undefined
    try {
      const fileName = reference.localImagePath ? name : decodeURIComponent(name)
      const file = this.resolveAssetFilePath(project.slug, fileName)
      return file ? readLibraryImageFile(file, true) : undefined
    } catch {
      return undefined
    }
  }

  public async promoteReferenceToLibrary(input: PromoteReferenceInput) {
    const before = this.requireProjectReference(input.projectId, input.referenceId)
    let cover = this.readProjectReferenceCover(before.project, before.reference)
    let downloaded: Buffer | undefined
    if (!cover && before.reference.imageUrl &&
        (input.forceCreate || !this.findPromotedItem(before.project, before.reference))) {
      try {
        downloaded = (await downloadSafeCoverImage(before.reference.imageUrl)).buffer
      } catch {
        // The original source URL remains available when a cover cannot be cached.
      }
      const latest = this.requireProjectReference(input.projectId, input.referenceId)
      cover = this.readProjectReferenceCover(latest.project, latest.reference) ??
        (latest.reference.imageUrl === before.reference.imageUrl ? downloaded : undefined)
    }
    const { project, reference } = this.requireProjectReference(input.projectId, input.referenceId)
    const duplicate = input.forceCreate ? undefined : this.findPromotedItem(project, reference)
    const coverFileName = cover && !duplicate?.localAssetUrl && sniffRasterImage(cover)
      ? this.saveRaster(cover).fileName : ''

    try {
      const item = duplicate ?? this.newLibraryItem({
        kind: reference.type === 'ai_concept' ? 'image'
          : reference.sourceUrl ? 'web_link' : coverFileName || reference.imageUrl ? 'image' : 'note',
        captureSource: 'project_ref',
        title: reference.title.trim().slice(0, 200) || '项目参考',
        category: reference.category,
        eventTypes: [project.eventType],
        tags: reference.tags.slice(0, 30).map((tag) => tag.slice(0, 40)),
        highlights: reference.highlights.slice(0, 20).map((highlight) => highlight.slice(0, 300)),
        sourceName: reference.sourceName.slice(0, 80),
        sourceUrl: reference.sourceUrl.slice(0, 2048),
        imageUrl: coverFileName && cover === downloaded ? normalizedSourceUrl(reference.imageUrl) : '',
        brandName: reference.brandName ?? '',
        summaryNotes: reference.notes ?? '',
        isStarred: reference.isStarred,
        accentGradient: reference.accentGradient,
        originRef: { projectId: project.id, projectName: project.name, referenceId: reference.id }
      })
      const nextProject = reference.libraryItemId === item.id ? project : {
        ...project,
        references: project.references.map((entry) => entry.id === reference.id ? { ...entry, libraryItemId: item.id } : entry),
        updatedAt: new Date().toISOString()
      }
      const updatedItem = this.commitLibraryItem({
        ...item,
        category: input.category ?? item.category,
        tags: input.tags ?? item.tags,
        brandName: input.brandName ?? item.brandName,
        summaryNotes: input.summaryNotes ?? item.summaryNotes,
        coverFileName: coverFileName || item.coverFileName,
        linkedProjectIds: [...item.linkedProjectIds, project.id],
        linkedClientIds: [...item.linkedClientIds, project.clientId, ...(input.extraClientIds ?? [])]
      }, nextProject)
      return { item: updatedItem, project: nextProject }
    } finally {
      if (coverFileName) this.cleanupUnreferencedLibraryFile('media', coverFileName)
    }
  }

  public addLibraryItemToProject(input: AddLibraryToProjectInput) {
    const item = this.requireLibraryItem(input.libraryItemId)
    const project = this.getProject(input.projectId)
    if (!project) throw new Error('未找到项目')
    const duplicate = project.references.find((ref) => ref.libraryItemId === item.id)
    if (duplicate && item.linkedProjectIds.includes(project.id)) return { item, project, reference: duplicate }

    const cover = !duplicate ? this.resolveLibraryFile('media', item.coverFileName) : null
    const fileName = cover ? `lib-${item.coverFileName}` : ''
    const assets = cover ? this.getProjectAssetsDir(project.id) : ''
    const localImagePath = cover ? path.join(assets, fileName) : ''
    const copyCover = cover && !resolveContainedFile(assets, fileName)
    if (copyCover) fs.copyFileSync(cover, localImagePath, fs.constants.COPYFILE_EXCL)

    const reference: ReferenceItem = duplicate ?? {
      id: randomUUID(),
      type: item.kind === 'image' ? 'visual_ref' : 'case_study',
      title: item.title,
      sourceName: item.sourceName,
      sourceUrl: item.sourceUrl,
      imageUrl: cover ? item.imageUrl : '',
      localImagePath,
      localAssetUrl: cover ? assetUrl(project.slug, fileName) : '',
      category: input.category ?? toReferenceCategory(item.category),
      highlights: item.highlights,
      tags: item.tags,
      linkedZone: input.linkedZone ?? '',
      isStarred: item.isStarred,
      accentGradient: item.accentGradient,
      libraryItemId: item.id,
      notes: item.kind === 'note' && item.description
        ? [item.description, item.summaryNotes].filter(Boolean).join('\n\n').slice(0, 20000)
        : item.summaryNotes || item.extractedExcerpt,
      brandName: item.brandName,
      libraryKind: item.kind
    }
    const nextProject = duplicate ? project : {
      ...project, references: [reference, ...project.references], updatedAt: new Date().toISOString()
    }
    try {
      const updated = this.commitLibraryItem({ ...item, linkedProjectIds: [...item.linkedProjectIds, project.id] }, nextProject)
      return { item: updated, project: nextProject, reference }
    } catch (error) {
      if (copyCover) {
        try {
          fs.rmSync(localImagePath, { force: true })
        } catch (cleanupError) {
          console.warn('无法清理未提交的项目封面', cleanupError)
        }
      }
      throw error
    }
  }

  public resolveLibraryItemTargetFile(itemId: string, target: 'attachment' | 'cover'): string | null {
    const item = this.getLibraryItem(itemId)
    if (!item) return null
    if (target === 'cover') return this.resolveLibraryFile('media', item.coverFileName)
    return item.attachment
      ? this.resolveLibraryFile(item.attachment.storageBucket, item.attachment.storedFileName)
      : null
  }

  public getSettings(): AISettings {
    return this.state.settings
  }

  public updateSettings(settings: AISettings): AISettings {
    this.state.settings = settings
    this.persist()
    return this.state.settings
  }

  public recordRun(run: AgentRunRecord): void {
    const idx = this.state.recentRuns.findIndex((r) => r.id === run.id)
    if (idx >= 0) {
      this.state.recentRuns[idx] = run
    } else {
      this.state.recentRuns.unshift(run)
    }
    if (this.state.recentRuns.length > 40) {
      this.state.recentRuns = this.state.recentRuns.slice(0, 40)
    }
    this.persist()
  }
}
