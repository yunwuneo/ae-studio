import fs from 'fs'
import path from 'path'
import { EVENT_DOMAIN_PRESETS } from '../../shared/presets'
import type {
  AISettings,
  AgentRunRecord,
  ClientProfile,
  CreateProjectInput,
  Project,
  WorkspaceStateSnapshot
} from '../../shared/types'
import { createDefaultSettings, createSeedClients, createSeedProjects } from './seed'

interface PersistedData {
  version: number
  clients: ClientProfile[]
  projects: Project[]
  settings: AISettings
  recentRuns: AgentRunRecord[]
}

function slugify(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return cleaned || `project-${Date.now()}`
}

export class LocalWorkspaceStore {
  private readonly dataDir: string
  private readonly storeFile: string
  private readonly projectsRootDir: string
  private state: PersistedData

  constructor(baseDir: string) {
    this.dataDir = path.join(baseDir, 'ae-studio-data')
    this.storeFile = path.join(this.dataDir, 'workspace.json')
    this.projectsRootDir = path.join(this.dataDir, 'projects')

    fs.mkdirSync(this.dataDir, { recursive: true })
    fs.mkdirSync(this.projectsRootDir, { recursive: true })

    this.state = this.loadOrSeed()
    this.syncAllProjectContexts()
  }

  private loadOrSeed(): PersistedData {
    if (fs.existsSync(this.storeFile)) {
      try {
        const raw = fs.readFileSync(this.storeFile, 'utf-8')
        const parsed = JSON.parse(raw) as PersistedData
        if (parsed && Array.isArray(parsed.projects) && Array.isArray(parsed.clients)) {
          const defaults = createDefaultSettings()
          parsed.settings = {
            ...defaults,
            ...(parsed.settings ?? {}),
            providers: {
              ...defaults.providers,
              ...(parsed.settings?.providers ?? {})
            },
            routing: {
              ...defaults.routing,
              ...(parsed.settings?.routing ?? {})
            }
          }
          parsed.recentRuns = Array.isArray(parsed.recentRuns) ? parsed.recentRuns : []
          return parsed
        }
      } catch {
        // Fallback to fresh seed if corrupted
      }
    }

    const seeded: PersistedData = {
      version: 1,
      clients: createSeedClients(),
      projects: createSeedProjects(),
      settings: createDefaultSettings(),
      recentRuns: []
    }
    this.writeAtomic(seeded)
    return seeded
  }

  private writeAtomic(data: PersistedData): void {
    const tmpFile = `${this.storeFile}.tmp`
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8')
    fs.renameSync(tmpFile, this.storeFile)
  }

  private persist(): void {
    this.writeAtomic(this.state)
  }

  public getDataDir(): string {
    return this.dataDir
  }

  public getProjectWorkspaceDir(projectId: string): string {
    const project = this.state.projects.find((p) => p.id === projectId)
    const slug = project ? project.slug : projectId
    const dir = path.join(this.projectsRootDir, slug)
    fs.mkdirSync(path.join(dir, '.ae-context'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'brief'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'assets'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'exports'), { recursive: true })
    return dir
  }

  public getProjectAssetsDir(projectId: string): string {
    const dir = path.join(this.getProjectWorkspaceDir(projectId), 'assets')
    fs.mkdirSync(dir, { recursive: true })
    return dir
  }

  public resolveAssetFilePath(slug: string, fileName: string): string | null {
    const safeSlug = path.basename(slug)
    const safeFile = path.basename(fileName)
    const candidate = path.join(this.projectsRootDir, safeSlug, 'assets', safeFile)
    if (fs.existsSync(candidate)) {
      return candidate
    }
    return null
  }

  public syncProjectContextFiles(projectId: string): string {
    const project = this.state.projects.find((p) => p.id === projectId)
    if (!project) return this.projectsRootDir

    const dir = this.getProjectWorkspaceDir(projectId)
    const ctxDir = path.join(dir, '.ae-context')
    const client = this.state.clients.find((c) => c.id === project.clientId)
    const preset = EVENT_DOMAIN_PRESETS[project.eventType]

    const clientMd = client
      ? [
          `# 客户大脑：${client.name}`,
          `- **行业**：${client.industry}`,
          `- **品牌调性**：${client.brandTone.join(' / ')}`,
          `- **视觉关键词**：${client.visualKeywords.join(' / ')}`,
          `- **目标客群**：${client.targetAudience}`,
          '',
          '## 关键决策人与偏好',
          ...client.stakeholders.map(
            (s) => `- **${s.name}（${s.role}）**：审美偏好「${s.aestheticPref}」；核心关切「${s.coreConcern}」`
          ),
          '',
          '## 绝对红线与雷区',
          ...client.redlines.map((r) => `- ${r}`),
          '',
          '## AE 私域备注',
          client.notes || '无'
        ].join('\n')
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

    fs.writeFileSync(path.join(ctxDir, 'client-brain.md'), clientMd, 'utf-8')
    fs.writeFileSync(path.join(ctxDir, 'domain-preset.md'), presetMd, 'utf-8')
    fs.writeFileSync(path.join(ctxDir, 'aligned-brief.md'), alignedLines, 'utf-8')

    return dir
  }

  private syncAllProjectContexts(): void {
    for (const project of this.state.projects) {
      this.syncProjectContextFiles(project.id)
    }
  }

  public getSnapshot(): WorkspaceStateSnapshot {
    return {
      clients: this.state.clients,
      projects: this.state.projects,
      settings: this.state.settings,
      recentRuns: this.state.recentRuns.slice(0, 30),
      dataDir: this.dataDir
    }
  }

  public getClient(clientId: string): ClientProfile | undefined {
    return this.state.clients.find((c) => c.id === clientId)
  }

  public saveClient(client: ClientProfile): ClientProfile {
    const now = new Date().toISOString()
    const next: ClientProfile = {
      ...client,
      id: client.id || `client-${Date.now()}`,
      createdAt: client.createdAt || now,
      updatedAt: now
    }
    const idx = this.state.clients.findIndex((c) => c.id === next.id)
    if (idx >= 0) {
      this.state.clients[idx] = next
    } else {
      this.state.clients.unshift(next)
    }
    this.persist()
    this.syncAllProjectContexts()
    return next
  }

  public deleteClient(clientId: string): void {
    this.state.clients = this.state.clients.filter((c) => c.id !== clientId)
    this.persist()
  }

  public getProject(projectId: string): Project | undefined {
    return this.state.projects.find((p) => p.id === projectId)
  }

  public createProject(input: CreateProjectInput): Project {
    const now = new Date().toISOString()
    const id = `proj-${Date.now()}`
    const slug = `${slugify(input.name)}-${String(Date.now()).slice(-4)}`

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
    const next: Project = {
      ...project,
      updatedAt: new Date().toISOString()
    }
    const idx = this.state.projects.findIndex((p) => p.id === next.id)
    if (idx >= 0) {
      this.state.projects[idx] = next
    } else {
      this.state.projects.unshift(next)
    }
    this.persist()
    this.syncProjectContextFiles(next.id)
    return next
  }

  public deleteProject(projectId: string): void {
    this.state.projects = this.state.projects.filter((p) => p.id !== projectId)
    this.persist()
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
