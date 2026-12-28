import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { reconcileProjectFromQuestion } from '../../shared/briefSync'
import { EVENT_DOMAIN_PRESETS } from '../../shared/presets'
import {
  ClientProfileSchema,
  EventTypeSchema,
  LibraryCategorySchema,
  ReferenceCategorySchema,
  StakeholderDecisionPowerSchema,
  type AICapability,
  type AgentArtifactLink,
  type AgentNavigationIntent,
  type AgentRunRecord,
  type AgentStreamPayload,
  type AgentToolCallRecord,
  type AgentToolCategory,
  type AgentToolDescriptor,
  type AgentToolEntityType,
  type AlignmentQuestion,
  type BudgetItem,
  type ClientProfile,
  type DeckSlide,
  type EventType,
  type ExecutionSubView,
  type LibraryItem,
  type MaterialItem,
  type MindmapNodeItem,
  type Project,
  type ProjectStage,
  type ReferenceItem,
  type RunAgentTaskInput,
  type StrategySubView,
  type TimelineMilestone
} from '../../shared/types'
import { generateMarkdownOutline, generatePptxFile, generateXlsxFile } from '../export/exporter'
import type { ResearchService } from '../research/research'
import { buildMindmapFromDirection } from '../storage/seed'
import type { LocalWorkspaceStore } from '../storage/store'

export interface AgentTouchedEntity {
  entityType: AgentToolEntityType
  entityId: string
  entityName?: string
  action: 'created' | 'updated' | 'deleted' | 'viewed' | 'workflow' | 'exported'
  stage?: ProjectStage
}

export interface AgentToolSessionState {
  mutated: boolean
  boundProjectId?: string | null
  boundClientId?: string | null
  navigation?: AgentNavigationIntent
  artifact?: AgentArtifactLink
  toolCalls: AgentToolCallRecord[]
  touchedEntities: AgentTouchedEntity[]
}

export interface AgentToolContext {
  store: LocalWorkspaceStore
  research: ResearchService
  runCapability: (input: RunAgentTaskInput) => Promise<{ run: AgentRunRecord; project: Project }>
  defaultProjectId?: string
  defaultClientId?: string
  activeStage?: ProjectStage
  emit: (event: AgentStreamPayload) => void
  state: AgentToolSessionState
}

export interface ToolExecutionOutcome {
  ok: boolean
  label: string
  summary: string
  data?: unknown
  error?: string
  entityType?: AgentToolEntityType
  entityId?: string
  entityName?: string
}

interface AgentToolDefinition<TSchema extends z.ZodTypeAny = z.ZodTypeAny> {
  name: string
  category: AgentToolCategory
  description: string
  argsHint: string
  destructive?: boolean
  schema: TSchema
  execute: (args: z.infer<TSchema>, ctx: AgentToolContext) => Promise<ToolExecutionOutcome>
}

interface ErasedAgentToolDefinition {
  name: string
  category: AgentToolCategory
  description: string
  argsHint: string
  destructive?: boolean
  schema: z.ZodTypeAny
  execute: (args: unknown, ctx: AgentToolContext) => Promise<ToolExecutionOutcome>
}

export function createInitialToolSessionState(
  defaultProjectId?: string,
  defaultClientId?: string
): AgentToolSessionState {
  return {
    mutated: false,
    boundProjectId: defaultProjectId,
    boundClientId: defaultClientId,
    toolCalls: [],
    touchedEntities: []
  }
}

function defaultTargetDate(daysAhead = 45): string {
  const dt = new Date()
  dt.setDate(dt.getDate() + daysAhead)
  return dt.toISOString().slice(0, 10)
}

function normalizeStringList(val?: string[] | string): string[] {
  if (!val) return []
  if (Array.isArray(val)) return val.map((s) => s.trim()).filter(Boolean)
  return val
    .split(/[,，、;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function resolveClient(
  store: LocalWorkspaceStore,
  opts: { clientId?: string; clientName?: string; fallbackId?: string }
): { client?: ClientProfile; error?: string } {
  const clients = store.getSnapshot().clients
  if (opts.clientId) {
    const byId = clients.find((c) => c.id === opts.clientId)
    if (byId) return { client: byId }
    // Tolerance: model occasionally passes client name in clientId
    const byExactName = clients.find(
      (c) => c.name.toLowerCase() === opts.clientId!.trim().toLowerCase()
    )
    if (byExactName) return { client: byExactName }
    return { error: `未找到客户 ID「${opts.clientId}」` }
  }
  if (opts.clientName) {
    const needle = opts.clientName.trim().toLowerCase()
    const exact = clients.find((c) => c.name.toLowerCase() === needle)
    if (exact) return { client: exact }
    const partial = clients.filter((c) => c.name.toLowerCase().includes(needle))
    if (partial.length === 1) return { client: partial[0] }
    if (partial.length > 1) {
      return {
        error: `匹配到多个客户（${partial.map((c) => `${c.name}[${c.id}]`).join('、')}），请提供更精确的名称或 clientId`
      }
    }
    return { error: `未找到名称包含「${opts.clientName}」的客户` }
  }
  if (opts.fallbackId) {
    const byFallback = clients.find((c) => c.id === opts.fallbackId)
    if (byFallback) return { client: byFallback }
  }
  return { error: '请指定 clientId 或 clientName' }
}

function resolveProject(
  store: LocalWorkspaceStore,
  opts: { projectId?: string; projectName?: string },
  ctx: AgentToolContext
): { project?: Project; error?: string } {
  const projects = store.getSnapshot().projects
  if (opts.projectId) {
    const byId = projects.find((p) => p.id === opts.projectId || p.slug === opts.projectId)
    if (byId) return { project: byId }
    const byName = projects.find(
      (p) => p.name.toLowerCase() === opts.projectId!.trim().toLowerCase()
    )
    if (byName) return { project: byName }
    return { error: `未找到项目 ID「${opts.projectId}」` }
  }
  if (opts.projectName) {
    const needle = opts.projectName.trim().toLowerCase()
    const exact = projects.find((p) => p.name.toLowerCase() === needle)
    if (exact) return { project: exact }
    const partial = projects.filter((p) => p.name.toLowerCase().includes(needle))
    if (partial.length === 1) return { project: partial[0] }
    if (partial.length > 1) {
      return {
        error: `匹配到多个项目（${partial.map((p) => `${p.name}[${p.id}]`).join('、')}），请提供精确名称或 projectId`
      }
    }
    return { error: `未找到名称包含「${opts.projectName}」的项目` }
  }
  const activeId = ctx.state.boundProjectId || ctx.defaultProjectId
  if (activeId) {
    const active = projects.find((p) => p.id === activeId)
    if (active) return { project: active }
  }
  return { error: '当前未绑定项目，请提供 projectId 或 projectName' }
}

function resolveLibraryItem(
  store: LocalWorkspaceStore,
  opts: { itemId?: string; title?: string }
): { item?: LibraryItem; error?: string } {
  const items = store.listLibraryItems()
  if (opts.itemId) {
    const byId = items.find((i) => i.id === opts.itemId)
    if (byId) return { item: byId }
    return { error: `未找到资产 ID「${opts.itemId}」` }
  }
  if (opts.title) {
    const needle = opts.title.trim().toLowerCase()
    const exact = items.find((i) => i.title.toLowerCase() === needle)
    if (exact) return { item: exact }
    const partial = items.filter((i) => i.title.toLowerCase().includes(needle))
    if (partial.length === 1) return { item: partial[0] }
    if (partial.length > 1) {
      return {
        error: `匹配到多个资产（${partial.slice(0, 5).map((i) => `${i.title}[${i.id}]`).join('、')}），请提供精确 itemId`
      }
    }
    return { error: `未找到标题包含「${opts.title}」的资产` }
  }
  return { error: '请指定 itemId 或 title' }
}

function summarizeProjectRow(project: Project, clientName?: string) {
  const budgetMinEst = project.execution.budgetItems.reduce((s, i) => s + i.quantity * i.unitPriceMin, 0)
  const budgetMaxEst = project.execution.budgetItems.reduce((s, i) => s + i.quantity * i.unitPriceMax, 0)
  const primaryStrategy = project.strategies.find((s) => s.isPrimary) || project.strategies[0]
  return {
    id: project.id,
    name: project.name,
    clientId: project.clientId,
    clientName: clientName || '',
    eventType: project.eventType,
    eventTypeLabel: EVENT_DOMAIN_PRESETS[project.eventType].shortLabel,
    stage: project.stage,
    city: project.city,
    targetDate: project.targetDate,
    venueType: project.venueType,
    venueAreaSqm: project.venueAreaSqm,
    budgetMin: project.budgetMin,
    budgetMax: project.budgetMax,
    briefAligned: project.brief.isAligned,
    briefDecoded: Boolean(project.brief.decoded),
    pendingQuestions: project.brief.alignmentQuestions.filter((q) => q.status === 'pending').length,
    strategyCount: project.strategies.length,
    primaryStrategyTitle: primaryStrategy?.title || '',
    deckSlideCount: project.deckSlides.length,
    referenceCount: project.references.length,
    materialCount: project.execution.materials.length,
    budgetItemCount: project.execution.budgetItems.length,
    estimatedBudgetMin: budgetMinEst,
    estimatedBudgetMax: budgetMaxEst,
    milestoneCount: project.execution.milestones.length,
    updatedAt: project.updatedAt
  }
}

function buildCapabilityArtifact(project: Project, capability: AICapability): AgentArtifactLink {
  if (capability === 'brief_decode') {
    const gaps = project.brief.decoded?.missingGaps.length ?? 0
    const qs = project.brief.alignmentQuestions.length
    return {
      projectId: project.id,
      projectName: project.name,
      stage: 'brief',
      title: 'Brief 结构化拆解完成',
      meta: `${qs} 项对齐追问 · ${gaps} 项信息缺口`,
      ctaLabel: '进入 Brief 对齐'
    }
  }
  if (capability === 'strategy_research' || capability === 'creative_refine' || capability === 'visual_generate') {
    const primary = project.strategies.find((s) => s.isPrimary) || project.strategies[0]
    return {
      projectId: project.id,
      projectName: project.name,
      stage: 'strategy',
      title:
        capability === 'visual_generate'
          ? '空间氛围概念图已更新'
          : primary
            ? `主推：${primary.title}`
            : '策略创意已更新',
      meta: `${project.strategies.length} 套方向 · ${project.deckSlides.length} 页 PPT · ${project.references.length} 条参考`,
      ctaLabel: '进入策略工坊'
    }
  }
  const minSum = project.execution.budgetItems.reduce((s, i) => s + i.quantity * i.unitPriceMin, 0)
  const maxSum = project.execution.budgetItems.reduce((s, i) => s + i.quantity * i.unitPriceMax, 0)
  return {
    projectId: project.id,
    projectName: project.name,
    stage: 'execution',
    title: '报价与物料台账已生成',
    meta: `¥${(minSum / 10000).toFixed(1)}–${(maxSum / 10000).toFixed(1)}万 · ${project.execution.materials.length} 项物料`,
    ctaLabel: '查看报价与物料'
  }
}

function defineTool<TSchema extends z.ZodTypeAny>(
  def: AgentToolDefinition<TSchema>
): ErasedAgentToolDefinition {
  return {
    name: def.name,
    category: def.category,
    description: def.description,
    argsHint: def.argsHint,
    destructive: def.destructive,
    schema: def.schema,
    execute: (args, ctx) => def.execute(args as z.infer<TSchema>, ctx)
  }
}

const StakeholderInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1),
  role: z.string().trim().default('对接人'),
  aestheticPref: z.string().trim().default(''),
  coreConcern: z.string().trim().default(''),
  decisionPower: StakeholderDecisionPowerSchema.optional(),
  contactInfo: z.string().trim().default(''),
  communicationStyle: z.string().trim().default(''),
  taboos: z.string().trim().default('')
})

const StringListInput = z.union([z.array(z.string()), z.string()]).optional()

const ProjectTargetFields = {
  projectId: z.string().trim().optional(),
  projectName: z.string().trim().optional()
}

const ClientTargetFields = {
  clientId: z.string().trim().optional(),
  clientName: z.string().trim().optional()
}

// ==================== Tool Registry ====================

export const AGENT_TOOL_DEFINITIONS: ErasedAgentToolDefinition[] = [
  // ---------- A. Workspace & Search ----------
  defineTool({
    name: 'get_workspace_overview',
    category: 'read',
    description: '获取工作空间全局概览（所有客户、项目摘要与资产库统计）',
    argsHint: '{}',
    schema: z.object({}).passthrough(),
    async execute(_args, ctx) {
      const snap = ctx.store.getSnapshot()
      const clientMap = new Map(snap.clients.map((c) => [c.id, c.name]))
      return {
        ok: true,
        label: '读取工作空间概览',
        summary: `共 ${snap.clients.length} 位客户、${snap.projects.length} 个项目、${snap.libraryItems.length} 条资产`,
        entityType: 'workspace',
        data: {
          clientCount: snap.clients.length,
          projectCount: snap.projects.length,
          libraryItemCount: snap.libraryItems.length,
          activeProjectId: ctx.state.boundProjectId || ctx.defaultProjectId || null,
          activeClientId: ctx.state.boundClientId || ctx.defaultClientId || null,
          clients: snap.clients.map((c) => ({
            id: c.id,
            name: c.name,
            industry: c.industry,
            brandTone: c.brandTone,
            redlineCount: c.redlines.length,
            projectCount: snap.projects.filter((p) => p.clientId === c.id).length
          })),
          projects: snap.projects.map((p) => summarizeProjectRow(p, clientMap.get(p.clientId)))
        }
      }
    }
  }),

  defineTool({
    name: 'search_workspace',
    category: 'read',
    description: '按关键词跨客户、项目（含 Brief/策略/报价/物料/倒排/PPT）与资产库全局检索',
    argsHint: '{ query: string }',
    schema: z.object({ query: z.string().trim().min(1) }),
    async execute(args, ctx) {
      const q = args.query.toLowerCase()
      const snap = ctx.store.getSnapshot()
      const clients = snap.clients
        .filter((c) =>
          [c.name, c.industry, c.targetAudience, c.notes, ...c.brandTone, ...c.visualKeywords, ...c.redlines]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
        .map((c) => ({ id: c.id, name: c.name, industry: c.industry }))

      const projects = snap.projects
        .filter((p) => {
          const hay = [
            p.name,
            p.city,
            p.venueType,
            p.brief.rawText,
            p.brief.privateNotes,
            p.brief.decoded?.summary || '',
            ...p.strategies.map((s) => `${s.title} ${s.slogan} ${s.bigIdea}`),
            ...p.execution.budgetItems.map((b) => `${b.category} ${b.name} ${b.spec}`),
            ...p.execution.materials.map((m) => `${m.zoneName} ${m.itemName} ${m.craftSpec}`),
            ...p.deckSlides.map((d) => `${d.title} ${d.keyMessage}`)
          ]
            .join(' ')
            .toLowerCase()
          return hay.includes(q)
        })
        .map((p) => ({
          id: p.id,
          name: p.name,
          eventType: p.eventType,
          city: p.city,
          stage: p.stage
        }))

      const libraryItems = snap.libraryItems
        .filter((item) =>
          [
            item.title,
            item.description,
            item.brandName,
            item.summaryNotes,
            item.extractedExcerpt,
            ...item.tags,
            ...item.highlights
          ]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 12)
        .map((i) => ({ id: i.id, title: i.title, category: i.category, kind: i.kind, isStarred: i.isStarred }))

      const total = clients.length + projects.length + libraryItems.length
      return {
        ok: true,
        label: `检索「${args.query}」`,
        summary: `找到 ${clients.length} 位客户、${projects.length} 个项目、${libraryItems.length} 条资产`,
        entityType: 'workspace',
        data: { query: args.query, total, clients, projects, libraryItems }
      }
    }
  }),

  // ---------- B. Clients / 客户大脑 ----------
  defineTool({
    name: 'list_clients',
    category: 'read',
    description: '列出全部客户档案列表及关联项目/资产数量',
    argsHint: '{ query?: string }',
    schema: z.object({ query: z.string().trim().optional() }),
    async execute(args, ctx) {
      const snap = ctx.store.getSnapshot()
      const q = args.query?.toLowerCase()
      const list = snap.clients
        .filter(
          (c) =>
            !q ||
            c.name.toLowerCase().includes(q) ||
            c.industry.toLowerCase().includes(q) ||
            c.brandTone.some((t) => t.toLowerCase().includes(q))
        )
        .map((c) => ({
          id: c.id,
          name: c.name,
          industry: c.industry,
          cooperationStatus: c.cooperationStatus,
          typicalBudgetRange: c.typicalBudgetRange,
          brandTone: c.brandTone,
          visualKeywords: c.visualKeywords,
          redlines: c.redlines,
          stakeholderCount: c.stakeholders.length,
          pastCaseCount: c.pastCases.length,
          hasBrandAnalysis: Boolean(c.brandAnalysis),
          projectCount: snap.projects.filter((p) => p.clientId === c.id).length,
          libraryItemCount: snap.libraryItems.filter((i) => i.linkedClientIds.includes(c.id)).length
        }))
      return {
        ok: true,
        label: '读取客户列表',
        summary: `共 ${list.length} 位客户`,
        entityType: 'client',
        data: { count: list.length, clients: list }
      }
    }
  }),

  defineTool({
    name: 'get_client',
    category: 'read',
    description: '读取指定客户的完整客户大脑（调性、视觉词、受众、决策人偏好、绝对红线、备注与关联项目）',
    argsHint: '{ clientId?: string, clientName?: string }',
    schema: z.object(ClientTargetFields),
    async execute(args, ctx) {
      const res = resolveClient(ctx.store, {
        ...args,
        fallbackId: ctx.state.boundClientId || ctx.defaultClientId
      })
      if (!res.client) {
        return { ok: false, label: '读取客户档案', summary: res.error || '未找到客户', error: res.error }
      }
      const snap = ctx.store.getSnapshot()
      const linkedProjects = snap.projects
        .filter((p) => p.clientId === res.client!.id)
        .map((p) => summarizeProjectRow(p, res.client!.name))
      const linkedLibrary = snap.libraryItems
        .filter((i) => i.linkedClientIds.includes(res.client!.id))
        .map((i) => ({ id: i.id, title: i.title, category: i.category, isStarred: i.isStarred }))

      return {
        ok: true,
        label: `读取客户「${res.client.name}」`,
        summary: `${res.client.industry} · ${linkedProjects.length} 个项目 · ${res.client.redlines.length} 条红线`,
        entityType: 'client',
        entityId: res.client.id,
        entityName: res.client.name,
        data: { client: res.client, linkedProjects, linkedLibrary }
      }
    }
  }),

  defineTool({
    name: 'create_client',
    category: 'write',
    description: '创建新客户档案并写入客户大脑',
    argsHint:
      '{ name: string, industry?: string, brandTone?: string[], visualKeywords?: string[], targetAudience?: string, stakeholders?: [{name,role,aestheticPref,coreConcern}], redlines?: string[], notes?: string }',
    schema: z.object({
      name: z.string().trim().min(1, '请提供客户名称').max(120),
      industry: z.string().trim().max(120).optional().default('消费品与生活方式'),
      brandTone: StringListInput,
      visualKeywords: StringListInput,
      targetAudience: z.string().trim().max(500).optional().default(''),
      stakeholders: z.array(StakeholderInputSchema).optional().default([]),
      redlines: StringListInput,
      notes: z.string().trim().max(4000).optional().default('')
    }),
    async execute(args, ctx) {
      const now = new Date().toISOString()
      const client: ClientProfile = ClientProfileSchema.parse({
        id: `client-${randomUUID().slice(0, 8)}`,
        name: args.name,
        industry: args.industry || '消费品与生活方式',
        brandTone: normalizeStringList(args.brandTone),
        visualKeywords: normalizeStringList(args.visualKeywords),
        targetAudience: args.targetAudience || '',
        stakeholders: args.stakeholders.map((st, idx) => ({
          id: st.id || `st-${Date.now()}-${idx}`,
          name: st.name,
          role: st.role || '对接人',
          aestheticPref: st.aestheticPref || '',
          coreConcern: st.coreConcern || '',
          decisionPower: st.decisionPower,
          contactInfo: st.contactInfo || '',
          communicationStyle: st.communicationStyle || '',
          taboos: st.taboos || ''
        })),
        redlines: normalizeStringList(args.redlines),
        notes: args.notes || '',
        createdAt: now,
        updatedAt: now
      })
      const saved = ctx.store.saveClient(client)
      ctx.state.mutated = true
      ctx.state.boundClientId = saved.id
      ctx.state.touchedEntities.push({
        entityType: 'client',
        entityId: saved.id,
        entityName: saved.name,
        action: 'created'
      })
      return {
        ok: true,
        label: `创建客户「${saved.name}」`,
        summary: `已创建客户「${saved.name}」（${saved.industry}）`,
        entityType: 'client',
        entityId: saved.id,
        entityName: saved.name,
        data: { client: saved }
      }
    }
  }),

  defineTool({
    name: 'update_client',
    category: 'write',
    description: '更新客户档案字段（支持局部更新、追加红线/调性/决策人）',
    argsHint:
      '{ clientId?: string, clientName?: string, name?: string, industry?: string, brandTone?: string[], addBrandTone?: string[], visualKeywords?: string[], addVisualKeywords?: string[], targetAudience?: string, redlines?: string[], addRedlines?: string[], stakeholders?: [...], addStakeholders?: [...], notes?: string }',
    schema: z.object({
      ...ClientTargetFields,
      name: z.string().trim().min(1).max(120).optional(),
      industry: z.string().trim().max(120).optional(),
      brandTone: StringListInput,
      addBrandTone: StringListInput,
      visualKeywords: StringListInput,
      addVisualKeywords: StringListInput,
      targetAudience: z.string().trim().max(500).optional(),
      redlines: StringListInput,
      addRedlines: StringListInput,
      stakeholders: z.array(StakeholderInputSchema).optional(),
      addStakeholders: z.array(StakeholderInputSchema).optional(),
      notes: z.string().trim().max(4000).optional()
    }),
    async execute(args, ctx) {
      const res = resolveClient(ctx.store, {
        clientId: args.clientId,
        clientName: args.clientName,
        fallbackId: ctx.state.boundClientId || ctx.defaultClientId
      })
      if (!res.client) {
        return { ok: false, label: '更新客户档案', summary: res.error || '未找到客户', error: res.error }
      }
      const prev = res.client
      const brandTone =
        args.brandTone !== undefined
          ? normalizeStringList(args.brandTone)
          : [...new Set([...prev.brandTone, ...normalizeStringList(args.addBrandTone)])]
      const visualKeywords =
        args.visualKeywords !== undefined
          ? normalizeStringList(args.visualKeywords)
          : [...new Set([...prev.visualKeywords, ...normalizeStringList(args.addVisualKeywords)])]
      const redlines =
        args.redlines !== undefined
          ? normalizeStringList(args.redlines)
          : [...new Set([...prev.redlines, ...normalizeStringList(args.addRedlines)])]
      const stakeholders =
        args.stakeholders !== undefined
          ? args.stakeholders.map((st, idx) => ({
              id: st.id || `st-${Date.now()}-${idx}`,
              name: st.name,
              role: st.role || '对接人',
              aestheticPref: st.aestheticPref || '',
              coreConcern: st.coreConcern || '',
              decisionPower: st.decisionPower,
              contactInfo: st.contactInfo || '',
              communicationStyle: st.communicationStyle || '',
              taboos: st.taboos || ''
            }))
          : [
              ...prev.stakeholders,
              ...(args.addStakeholders || []).map((st, idx) => ({
                id: st.id || `st-${Date.now()}-${idx}`,
                name: st.name,
                role: st.role || '对接人',
                aestheticPref: st.aestheticPref || '',
                coreConcern: st.coreConcern || '',
                decisionPower: st.decisionPower,
                contactInfo: st.contactInfo || '',
                communicationStyle: st.communicationStyle || '',
                taboos: st.taboos || ''
              }))
            ]

      const saved = ctx.store.saveClient({
        ...prev,
        name: args.name ?? prev.name,
        industry: args.industry ?? prev.industry,
        brandTone,
        visualKeywords,
        targetAudience: args.targetAudience ?? prev.targetAudience,
        redlines,
        stakeholders,
        notes: args.notes ?? prev.notes
      })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'client',
        entityId: saved.id,
        entityName: saved.name,
        action: 'updated'
      })
      return {
        ok: true,
        label: `更新客户「${saved.name}」`,
        summary: `已更新客户「${saved.name}」档案`,
        entityType: 'client',
        entityId: saved.id,
        entityName: saved.name,
        data: { client: saved }
      }
    }
  }),

  defineTool({
    name: 'delete_client',
    category: 'write',
    destructive: true,
    description: '删除指定客户档案（仅当用户明确要求删除时调用，需传入 confirm: true）',
    argsHint: '{ clientId?: string, clientName?: string, confirm: true }',
    schema: z.object({
      ...ClientTargetFields,
      confirm: z.boolean()
    }),
    async execute(args, ctx) {
      if (!args.confirm) {
        return {
          ok: false,
          label: '删除客户',
          summary: '删除操作需要 confirm: true',
          error: '请先向用户确认删除意图并传入 confirm: true'
        }
      }
      const res = resolveClient(ctx.store, args)
      if (!res.client) {
        return { ok: false, label: '删除客户', summary: res.error || '未找到客户', error: res.error }
      }
      const { id, name } = res.client
      ctx.store.deleteClient(id)
      ctx.state.mutated = true
      if (ctx.state.boundClientId === id) ctx.state.boundClientId = null
      ctx.state.touchedEntities.push({
        entityType: 'client',
        entityId: id,
        entityName: name,
        action: 'deleted'
      })
      return {
        ok: true,
        label: `删除客户「${name}」`,
        summary: `已删除客户「${name}」`,
        entityType: 'client',
        entityId: id,
        entityName: name,
        data: { deletedClientId: id, deletedClientName: name }
      }
    }
  }),

  // ---------- C. Projects / 活动项目 ----------
  defineTool({
    name: 'list_projects',
    category: 'read',
    description: '列出全部活动项目（支持按 eventType / stage / clientId / clientName 筛选）',
    argsHint: '{ eventType?: "popup"|"roadshow"|"booth", stage?: "brief"|"strategy"|"execution", clientId?: string, clientName?: string }',
    schema: z.object({
      eventType: EventTypeSchema.optional(),
      stage: z.enum(['brief', 'strategy', 'execution']).optional(),
      ...ClientTargetFields
    }),
    async execute(args, ctx) {
      const snap = ctx.store.getSnapshot()
      const clientMap = new Map(snap.clients.map((c) => [c.id, c.name]))
      let filterClientId: string | undefined
      if (args.clientId || args.clientName) {
        const cRes = resolveClient(ctx.store, args)
        if (!cRes.client) {
          return { ok: false, label: '筛选项目列表', summary: cRes.error || '未找到客户', error: cRes.error }
        }
        filterClientId = cRes.client.id
      }
      const rows = snap.projects
        .filter((p) => {
          if (args.eventType && p.eventType !== args.eventType) return false
          if (args.stage && p.stage !== args.stage) return false
          if (filterClientId && p.clientId !== filterClientId) return false
          return true
        })
        .map((p) => summarizeProjectRow(p, clientMap.get(p.clientId)))
      return {
        ok: true,
        label: '读取项目列表',
        summary: `共 ${rows.length} 个项目`,
        entityType: 'project',
        data: { count: rows.length, projects: rows }
      }
    }
  }),

  defineTool({
    name: 'get_project',
    category: 'read',
    description: '读取指定项目的详细数据，可按 sections 选择 brief/strategies/mindmap/references/deck/execution',
    argsHint: '{ projectId?: string, projectName?: string, sections?: ("meta"|"brief"|"strategies"|"mindmap"|"references"|"deck"|"execution")[] }',
    schema: z.object({
      ...ProjectTargetFields,
      sections: z
        .array(z.enum(['meta', 'brief', 'strategies', 'mindmap', 'references', 'deck', 'execution']))
        .optional()
    }),
    async execute(args, ctx) {
      const res = resolveProject(ctx.store, args, ctx)
      if (!res.project) {
        return { ok: false, label: '读取项目详情', summary: res.error || '未找到项目', error: res.error }
      }
      const p = res.project
      const client = p.clientId ? ctx.store.getClient(p.clientId) : undefined
      const sections = new Set(
        args.sections && args.sections.length > 0
          ? args.sections
          : ['meta', 'brief', 'strategies', 'mindmap', 'references', 'deck', 'execution']
      )
      const data: Record<string, unknown> = {
        meta: summarizeProjectRow(p, client?.name)
      }
      if (sections.has('brief')) data.brief = p.brief
      if (sections.has('strategies')) data.strategies = p.strategies
      if (sections.has('mindmap')) data.mindmap = p.mindmap
      if (sections.has('references')) {
        data.references = p.references.map((r) => ({
          id: r.id,
          type: r.type,
          title: r.title,
          sourceName: r.sourceName,
          sourceUrl: r.sourceUrl,
          category: r.category,
          highlights: r.highlights,
          tags: r.tags,
          linkedZone: r.linkedZone,
          isStarred: r.isStarred,
          libraryItemId: r.libraryItemId
        }))
      }
      if (sections.has('deck')) data.deckSlides = p.deckSlides
      if (sections.has('execution')) data.execution = p.execution

      return {
        ok: true,
        label: `读取项目「${p.name}」`,
        summary: `${EVENT_DOMAIN_PRESETS[p.eventType].shortLabel} · ${p.city} · ${p.venueAreaSqm}㎡`,
        entityType: 'project',
        entityId: p.id,
        entityName: p.name,
        data
      }
    }
  }),

  defineTool({
    name: 'create_project',
    category: 'write',
    description: '创建新活动项目（支持通过 clientId 或 clientName 自动关联客户）',
    argsHint:
      '{ name: string, clientId?: string, clientName?: string, eventType?: "popup"|"roadshow"|"booth", city?: string, targetDate?: string, budgetMin?: number, budgetMax?: number, venueType?: string, venueAreaSqm?: number, rawBriefText?: string, privateNotes?: string }',
    schema: z.object({
      name: z.string().trim().min(1, '请提供项目名称').max(140),
      ...ClientTargetFields,
      eventType: EventTypeSchema.optional().default('popup'),
      city: z.string().trim().max(80).optional().default('上海'),
      targetDate: z.string().trim().max(32).optional(),
      budgetMin: z.coerce.number().finite().nonnegative().optional(),
      budgetMax: z.coerce.number().finite().nonnegative().optional(),
      venueType: z.string().trim().max(120).optional(),
      venueAreaSqm: z.coerce.number().finite().positive().optional(),
      rawBriefText: z.string().max(20000).optional().default(''),
      privateNotes: z.string().max(4000).optional()
    }),
    async execute(args, ctx) {
      let resolvedClientId = ''
      let resolvedClientName = ''
      if (args.clientId || args.clientName) {
        const cRes = resolveClient(ctx.store, args)
        if (!cRes.client) {
          return {
            ok: false,
            label: `创建项目「${args.name}」`,
            summary: cRes.error || '关联客户不存在',
            error: `${cRes.error}。若为新客户，请先调用 create_client 创建客户`
          }
        }
        resolvedClientId = cRes.client.id
        resolvedClientName = cRes.client.name
      } else if (ctx.state.boundClientId) {
        const bound = ctx.store.getClient(ctx.state.boundClientId)
        if (bound) {
          resolvedClientId = bound.id
          resolvedClientName = bound.name
        }
      }

      const eventType: EventType = args.eventType || 'popup'
      const defaultVenueType =
        eventType === 'booth'
          ? '展馆特装展位'
          : eventType === 'roadshow'
            ? '商圈中庭 / 户外广场'
            : '商圈室内中庭'
      let budgetMin = args.budgetMin ?? (args.budgetMax ? Math.round(args.budgetMax * 0.8) : 200000)
      let budgetMax = args.budgetMax ?? (args.budgetMin ? Math.round(args.budgetMin * 1.25) : 350000)
      if (budgetMin > budgetMax) [budgetMin, budgetMax] = [budgetMax, budgetMin]

      let created = ctx.store.createProject({
        name: args.name,
        clientId: resolvedClientId,
        eventType,
        city: args.city || '上海',
        targetDate: args.targetDate || defaultTargetDate(45),
        budgetMin,
        budgetMax,
        venueType: args.venueType || defaultVenueType,
        venueAreaSqm: args.venueAreaSqm ?? (eventType === 'booth' ? 36 : 50),
        rawBriefText: args.rawBriefText || ''
      })

      if (args.privateNotes?.trim()) {
        created = ctx.store.updateProject({
          ...created,
          brief: { ...created.brief, privateNotes: args.privateNotes.trim() }
        })
      }

      ctx.state.mutated = true
      ctx.state.boundProjectId = created.id
      if (resolvedClientId) ctx.state.boundClientId = resolvedClientId
      ctx.state.touchedEntities.push({
        entityType: 'project',
        entityId: created.id,
        entityName: created.name,
        action: 'created',
        stage: 'brief'
      })

      return {
        ok: true,
        label: `创建项目「${created.name}」`,
        summary: `已创建${EVENT_DOMAIN_PRESETS[created.eventType].shortLabel}项目「${created.name}」${resolvedClientName ? `（客户：${resolvedClientName}）` : ''}，预算 ¥${(created.budgetMin / 10000).toFixed(0)}–${(created.budgetMax / 10000).toFixed(0)}万`,
        entityType: 'project',
        entityId: created.id,
        entityName: created.name,
        data: { project: summarizeProjectRow(created, resolvedClientName) }
      }
    }
  }),

  defineTool({
    name: 'update_project',
    category: 'write',
    description: '更新项目基础参数（名称、关联客户、活动类型、阶段、城市、日期、预算区间、场地类型与面积）',
    argsHint:
      '{ projectId?: string, projectName?: string, name?: string, clientId?: string, clientName?: string, eventType?: "popup"|"roadshow"|"booth", stage?: "brief"|"strategy"|"execution", city?: string, targetDate?: string, budgetMin?: number, budgetMax?: number, venueType?: string, venueAreaSqm?: number }',
    schema: z.object({
      ...ProjectTargetFields,
      name: z.string().trim().min(1).max(140).optional(),
      ...ClientTargetFields,
      eventType: EventTypeSchema.optional(),
      stage: z.enum(['brief', 'strategy', 'execution']).optional(),
      city: z.string().trim().max(80).optional(),
      targetDate: z.string().trim().max(32).optional(),
      budgetMin: z.coerce.number().finite().nonnegative().optional(),
      budgetMax: z.coerce.number().finite().nonnegative().optional(),
      venueType: z.string().trim().max(120).optional(),
      venueAreaSqm: z.coerce.number().finite().positive().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '更新项目参数', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const prev = pRes.project
      let nextClientId = prev.clientId
      if (args.clientId !== undefined || args.clientName !== undefined) {
        if (args.clientId === '' && !args.clientName) {
          nextClientId = ''
        } else {
          const cRes = resolveClient(ctx.store, args)
          if (!cRes.client) {
            return { ok: false, label: '更新项目关联客户', summary: cRes.error || '客户不存在', error: cRes.error }
          }
          nextClientId = cRes.client.id
        }
      }

      let budgetMin = args.budgetMin ?? prev.budgetMin
      let budgetMax = args.budgetMax ?? prev.budgetMax
      if (budgetMin > budgetMax) [budgetMin, budgetMax] = [budgetMax, budgetMin]

      const updated = ctx.store.updateProject({
        ...prev,
        name: args.name ?? prev.name,
        clientId: nextClientId,
        eventType: args.eventType ?? prev.eventType,
        stage: args.stage ?? prev.stage,
        city: args.city ?? prev.city,
        targetDate: args.targetDate ?? prev.targetDate,
        budgetMin,
        budgetMax,
        venueType: args.venueType ?? prev.venueType,
        venueAreaSqm: args.venueAreaSqm ?? prev.venueAreaSqm
      })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'project',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: updated.stage
      })
      const client = updated.clientId ? ctx.store.getClient(updated.clientId) : undefined
      return {
        ok: true,
        label: `更新项目「${updated.name}」`,
        summary: `已更新项目「${updated.name}」基础参数`,
        entityType: 'project',
        entityId: updated.id,
        entityName: updated.name,
        data: { project: summarizeProjectRow(updated, client?.name) }
      }
    }
  }),

  defineTool({
    name: 'delete_project',
    category: 'write',
    destructive: true,
    description: '删除指定活动项目（仅当用户明确要求删除时调用，需传入 confirm: true）',
    argsHint: '{ projectId?: string, projectName?: string, confirm: true }',
    schema: z.object({
      ...ProjectTargetFields,
      confirm: z.boolean()
    }),
    async execute(args, ctx) {
      if (!args.confirm) {
        return {
          ok: false,
          label: '删除项目',
          summary: '删除操作需要 confirm: true',
          error: '请先向用户确认删除意图并传入 confirm: true'
        }
      }
      const res = resolveProject(ctx.store, args, ctx)
      if (!res.project) {
        return { ok: false, label: '删除项目', summary: res.error || '未找到项目', error: res.error }
      }
      const { id, name } = res.project
      ctx.store.deleteProject(id)
      ctx.state.mutated = true
      if (ctx.state.boundProjectId === id) ctx.state.boundProjectId = null
      ctx.state.touchedEntities.push({
        entityType: 'project',
        entityId: id,
        entityName: name,
        action: 'deleted'
      })
      return {
        ok: true,
        label: `删除项目「${name}」`,
        summary: `已删除项目「${name}」`,
        entityType: 'project',
        entityId: id,
        entityName: name,
        data: { deletedProjectId: id, deletedProjectName: name }
      }
    }
  }),

  // ---------- D. 01 Brief Alignment ----------
  defineTool({
    name: 'update_brief',
    category: 'write',
    description: '更新项目原始 Brief 文本、AE 私下备注或锁定对齐状态',
    argsHint: '{ projectId?: string, projectName?: string, rawText?: string, appendRawText?: string, privateNotes?: string, appendPrivateNotes?: string, isAligned?: boolean }',
    schema: z.object({
      ...ProjectTargetFields,
      rawText: z.string().max(30000).optional(),
      appendRawText: z.string().max(15000).optional(),
      privateNotes: z.string().max(6000).optional(),
      appendPrivateNotes: z.string().max(4000).optional(),
      isAligned: z.boolean().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '更新 Brief', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const nextRawText =
        args.rawText !== undefined
          ? args.rawText
          : args.appendRawText
            ? [p.brief.rawText.trim(), args.appendRawText.trim()].filter(Boolean).join('\n\n')
            : p.brief.rawText
      const nextPrivateNotes =
        args.privateNotes !== undefined
          ? args.privateNotes
          : args.appendPrivateNotes
            ? [p.brief.privateNotes.trim(), args.appendPrivateNotes.trim()].filter(Boolean).join('\n')
            : p.brief.privateNotes
      const nextAligned = args.isAligned ?? p.brief.isAligned

      const updated = ctx.store.updateProject({
        ...p,
        brief: {
          ...p.brief,
          rawText: nextRawText,
          privateNotes: nextPrivateNotes,
          isAligned: nextAligned,
          alignedAt: nextAligned ? p.brief.alignedAt || new Date().toISOString() : undefined
        }
      })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'brief',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'brief'
      })
      return {
        ok: true,
        label: `更新 Brief · ${updated.name}`,
        summary: args.isAligned === true ? '已更新并锁定 Brief 对齐状态' : '已更新项目 Brief 内容',
        entityType: 'brief',
        entityId: updated.id,
        entityName: updated.name,
        data: {
          projectId: updated.id,
          isAligned: updated.brief.isAligned,
          rawTextLength: updated.brief.rawText.length,
          privateNotes: updated.brief.privateNotes
        }
      }
    }
  }),

  defineTool({
    name: 'upsert_alignment_question',
    category: 'write',
    description: '回答/更新指定对齐追问卡（按 questionId / questionIndex(从1开始) / questionMatch），或新增一条对齐追问卡',
    argsHint:
      '{ projectId?: string, projectName?: string, questionId?: string, questionIndex?: number, questionMatch?: string, category?: string, question?: string, rationale?: string, selectionMode?: "single"|"multiple", suggestedOptions?: string[], selectedOptions?: string[], customAnswer?: string, status?: "pending"|"answered"|"ask_client" }',
    schema: z.object({
      ...ProjectTargetFields,
      questionId: z.string().trim().optional(),
      questionIndex: z.coerce.number().int().min(1).optional(),
      questionMatch: z.string().trim().optional(),
      category: z.string().trim().optional(),
      question: z.string().trim().optional(),
      rationale: z.string().trim().optional(),
      selectionMode: z.enum(['single', 'multiple']).optional(),
      suggestedOptions: StringListInput,
      selectedOptions: StringListInput,
      customAnswer: z.string().optional(),
      status: z.enum(['pending', 'answered', 'ask_client']).optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '更新对齐追问', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const list = [...p.brief.alignmentQuestions]

      let idx = -1
      if (args.questionId) idx = list.findIndex((q) => q.id === args.questionId)
      else if (args.questionIndex !== undefined) idx = args.questionIndex - 1
      else if (args.questionMatch) {
        const needle = args.questionMatch.toLowerCase()
        idx = list.findIndex(
          (q) => q.question.toLowerCase().includes(needle) || q.category.toLowerCase().includes(needle)
        )
      }

      let savedQ: AlignmentQuestion
      let isNew = false
      if (idx >= 0 && idx < list.length) {
        const prev = list[idx]
        const nextSelected =
          args.selectedOptions !== undefined ? normalizeStringList(args.selectedOptions) : prev.selectedOptions
        const nextCustom = args.customAnswer !== undefined ? args.customAnswer : prev.customAnswer
        const inferredStatus =
          args.status ??
          (nextSelected.length > 0 || nextCustom.trim() ? 'answered' : prev.status)
        savedQ = {
          ...prev,
          category: args.category ?? prev.category,
          question: args.question ?? prev.question,
          rationale: args.rationale ?? prev.rationale,
          selectionMode: args.selectionMode ?? prev.selectionMode,
          suggestedOptions:
            args.suggestedOptions !== undefined
              ? normalizeStringList(args.suggestedOptions)
              : prev.suggestedOptions,
          selectedOptions: nextSelected,
          customAnswer: nextCustom,
          status: inferredStatus
        }
        list[idx] = savedQ
      } else {
        if (!args.question) {
          return {
            ok: false,
            label: '更新对齐追问',
            summary: '未匹配到已有问题，新增追问需提供 question',
            error: '未找到匹配的追问卡；若要新增追问请提供 question 字段'
          }
        }
        isNew = true
        const sel = normalizeStringList(args.selectedOptions)
        savedQ = {
          id: `aq-${randomUUID().slice(0, 8)}`,
          category: args.category || '关键确认',
          question: args.question,
          rationale: args.rationale || '',
          selectionMode: args.selectionMode || 'single',
          suggestedOptions: normalizeStringList(args.suggestedOptions),
          selectedOptions: sel,
          customAnswer: args.customAnswer || '',
          status: args.status ?? (sel.length > 0 || args.customAnswer?.trim() ? 'answered' : 'pending')
        }
        list.push(savedQ)
      }

      const projectWithQuestions: Project = {
        ...p,
        brief: { ...p.brief, alignmentQuestions: list }
      }
      const synced = reconcileProjectFromQuestion(projectWithQuestions, savedQ)
      const updated = ctx.store.updateProject(synced.project)
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'brief',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'brief'
      })
      const syncNote = synced.changed ? `，并已同步更新项目参数（${synced.changes.join('、')}）` : ''
      return {
        ok: true,
        label: isNew ? `新增对齐追问 · ${savedQ.category}` : `更新对齐追问 · ${savedQ.category}`,
        summary: `${isNew ? '已新增' : '已更新'}「${savedQ.question.slice(0, 32)}」(${savedQ.status})${syncNote}`,
        entityType: 'brief',
        entityId: updated.id,
        entityName: updated.name,
        data: {
          question: savedQ,
          totalQuestions: list.length,
          syncedProjectPatch: synced.changed ? synced.patch : undefined,
          syncedChanges: synced.changes
        }
      }
    }
  }),

  // ---------- E. 02 Strategy Lab ----------
  defineTool({
    name: 'set_primary_strategy',
    category: 'write',
    description: '将指定策略方向设为主推方向（可选同步重建思维导图）',
    argsHint: '{ projectId?: string, projectName?: string, directionId?: string, directionMatch?: string, rebuildMindmap?: boolean }',
    schema: z.object({
      ...ProjectTargetFields,
      directionId: z.string().trim().optional(),
      directionMatch: z.string().trim().optional(),
      rebuildMindmap: z.boolean().optional().default(false)
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '切换主推策略', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const needle = (args.directionMatch || '').toLowerCase()
      const target =
        (args.directionId && p.strategies.find((s) => s.id === args.directionId)) ||
        (needle &&
          p.strategies.find(
            (s) => s.label.toLowerCase().includes(needle) || s.title.toLowerCase().includes(needle)
          ))
      if (!target) {
        return {
          ok: false,
          label: '切换主推策略',
          summary: '未找到匹配的策略方向',
          error: `未找到指定策略方向，现有方向：${p.strategies.map((s) => `${s.label}:${s.title}[${s.id}]`).join('；')}`
        }
      }
      const strategies = p.strategies.map((s) => ({ ...s, isPrimary: s.id === target.id }))
      const nextPrimary = strategies.find((s) => s.id === target.id)!
      const updated = ctx.store.updateProject({
        ...p,
        strategies,
        mindmap: args.rebuildMindmap ? buildMindmapFromDirection(nextPrimary) : p.mindmap
      })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'strategy'
      })
      return {
        ok: true,
        label: `主推策略设为「${nextPrimary.title}」`,
        summary: `已将「${nextPrimary.label} · ${nextPrimary.title}」设为推荐主推${args.rebuildMindmap ? '并重建思维导图' : ''}`,
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        data: { primaryDirectionId: nextPrimary.id, title: nextPrimary.title, rebuiltMindmap: args.rebuildMindmap }
      }
    }
  }),

  defineTool({
    name: 'update_strategy_direction',
    category: 'write',
    description: '修改指定策略方向的标题、Slogan、Big Idea、洞察、视觉调性、预算评估或互动/传播要点',
    argsHint:
      '{ projectId?: string, projectName?: string, directionId?: string, directionMatch?: string, title?: string, slogan?: string, positioningTag?: string, insight?: string, bigIdea?: string, visualDirection?: string, budgetFitScore?: number, budgetFitComment?: string, toneKeywords?: string[], feasibilityNotes?: string[], interactionMechanics?: string[], viralHooks?: string[] }',
    schema: z.object({
      ...ProjectTargetFields,
      directionId: z.string().trim().optional(),
      directionMatch: z.string().trim().optional(),
      title: z.string().trim().optional(),
      slogan: z.string().trim().optional(),
      positioningTag: z.string().trim().optional(),
      insight: z.string().trim().optional(),
      bigIdea: z.string().trim().optional(),
      visualDirection: z.string().trim().optional(),
      budgetFitScore: z.coerce.number().min(1).max(100).optional(),
      budgetFitComment: z.string().trim().optional(),
      toneKeywords: StringListInput,
      feasibilityNotes: StringListInput,
      interactionMechanics: StringListInput,
      viralHooks: StringListInput
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '更新策略方向', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const needle = (args.directionMatch || '').toLowerCase()
      const target =
        (args.directionId && p.strategies.find((s) => s.id === args.directionId)) ||
        (needle &&
          p.strategies.find(
            (s) => s.label.toLowerCase().includes(needle) || s.title.toLowerCase().includes(needle)
          )) ||
        p.strategies.find((s) => s.isPrimary) ||
        p.strategies[0]
      if (!target) {
        return { ok: false, label: '更新策略方向', summary: '该项目尚无策略方向', error: '请先生成策略方向' }
      }
      const nextDir = {
        ...target,
        title: args.title ?? target.title,
        slogan: args.slogan ?? target.slogan,
        positioningTag: args.positioningTag ?? target.positioningTag,
        insight: args.insight ?? target.insight,
        bigIdea: args.bigIdea ?? target.bigIdea,
        visualDirection: args.visualDirection ?? target.visualDirection,
        budgetFitScore: args.budgetFitScore ?? target.budgetFitScore,
        budgetFitComment: args.budgetFitComment ?? target.budgetFitComment,
        toneKeywords: args.toneKeywords !== undefined ? normalizeStringList(args.toneKeywords) : target.toneKeywords,
        feasibilityNotes:
          args.feasibilityNotes !== undefined ? normalizeStringList(args.feasibilityNotes) : target.feasibilityNotes,
        interactionMechanics:
          args.interactionMechanics !== undefined
            ? normalizeStringList(args.interactionMechanics)
            : target.interactionMechanics,
        viralHooks: args.viralHooks !== undefined ? normalizeStringList(args.viralHooks) : target.viralHooks
      }
      const updated = ctx.store.updateProject({
        ...p,
        strategies: p.strategies.map((s) => (s.id === target.id ? nextDir : s))
      })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'strategy'
      })
      return {
        ok: true,
        label: `更新策略「${nextDir.title}」`,
        summary: `已更新策略方向「${nextDir.title}」`,
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        data: { direction: nextDir }
      }
    }
  }),

  defineTool({
    name: 'upsert_mindmap_node',
    category: 'write',
    description: '新增或修改思维导图节点',
    argsHint:
      '{ projectId?: string, projectName?: string, nodeId?: string, parentId?: string, category?: "root"|"insight"|"zone"|"mechanic"|"viral"|"material", title: string, detail?: string, costTag?: string, adopted?: boolean }',
    schema: z.object({
      ...ProjectTargetFields,
      nodeId: z.string().trim().optional(),
      parentId: z.string().trim().nullable().optional(),
      category: z.enum(['root', 'insight', 'zone', 'mechanic', 'viral', 'material']).optional(),
      title: z.string().trim().min(1),
      detail: z.string().optional(),
      costTag: z.string().optional(),
      adopted: z.boolean().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '编辑思维导图节点', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const existing = args.nodeId ? p.mindmap.nodes.find((n) => n.id === args.nodeId) : undefined
      let nextNodes: MindmapNodeItem[]
      let savedNode: MindmapNodeItem
      if (existing) {
        savedNode = {
          ...existing,
          parentId: args.parentId !== undefined ? args.parentId : existing.parentId,
          category: args.category ?? existing.category,
          title: args.title,
          detail: args.detail ?? existing.detail,
          costTag: args.costTag ?? existing.costTag,
          adopted: args.adopted ?? existing.adopted
        }
        nextNodes = p.mindmap.nodes.map((n) => (n.id === existing.id ? savedNode : n))
      } else {
        const root = p.mindmap.nodes.find((n) => n.parentId === null)
        savedNode = {
          id: `node-${randomUUID().slice(0, 8)}`,
          parentId: args.parentId !== undefined ? args.parentId : root?.id ?? null,
          category: args.category || (root ? 'zone' : 'root'),
          title: args.title,
          detail: args.detail || '',
          costTag: args.costTag,
          adopted: args.adopted ?? true
        }
        nextNodes = [...p.mindmap.nodes, savedNode]
      }
      const updated = ctx.store.updateProject({ ...p, mindmap: { nodes: nextNodes } })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'strategy'
      })
      return {
        ok: true,
        label: `${existing ? '更新' : '新增'}导图节点「${savedNode.title}」`,
        summary: `已${existing ? '更新' : '新增'}思维导图节点「${savedNode.title}」`,
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        data: { node: savedNode, totalNodes: nextNodes.length }
      }
    }
  }),

  defineTool({
    name: 'delete_mindmap_node',
    category: 'write',
    description: '删除指定思维导图节点及其子节点',
    argsHint: '{ projectId?: string, projectName?: string, nodeId?: string, titleMatch?: string }',
    schema: z.object({
      ...ProjectTargetFields,
      nodeId: z.string().trim().optional(),
      titleMatch: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '删除导图节点', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const target =
        (args.nodeId && p.mindmap.nodes.find((n) => n.id === args.nodeId)) ||
        (args.titleMatch &&
          p.mindmap.nodes.find((n) => n.title.toLowerCase().includes(args.titleMatch!.toLowerCase())))
      if (!target) {
        return { ok: false, label: '删除导图节点', summary: '未找到指定节点', error: '未找到匹配的思维导图节点' }
      }
      const toRemove = new Set<string>([target.id])
      let added = true
      while (added) {
        added = false
        for (const n of p.mindmap.nodes) {
          if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
            toRemove.add(n.id)
            added = true
          }
        }
      }
      const nextNodes = p.mindmap.nodes.filter((n) => !toRemove.has(n.id))
      const updated = ctx.store.updateProject({ ...p, mindmap: { nodes: nextNodes } })
      ctx.state.mutated = true
      return {
        ok: true,
        label: `删除导图节点「${target.title}」`,
        summary: `已删除节点「${target.title}」等共 ${toRemove.size} 个节点`,
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        data: { removedCount: toRemove.size, remainingNodes: nextNodes.length }
      }
    }
  }),

  defineTool({
    name: 'upsert_deck_slide',
    category: 'write',
    description: '新增或修改 PPT 提案页（按 slideId 或 1-based pageNumber 定位）',
    argsHint:
      '{ projectId?: string, projectName?: string, slideId?: string, pageNumber?: number, slideType?: string, title?: string, subtitle?: string, keyMessage?: string, bullets?: string[], layoutHint?: string, visualNotes?: string, speakerNotes?: string, referenceIds?: string[] }',
    schema: z.object({
      ...ProjectTargetFields,
      slideId: z.string().trim().optional(),
      pageNumber: z.coerce.number().int().min(1).optional(),
      slideType: z.string().trim().optional(),
      title: z.string().trim().optional(),
      subtitle: z.string().trim().optional(),
      keyMessage: z.string().trim().optional(),
      bullets: z.array(z.string()).optional(),
      layoutHint: z.string().trim().optional(),
      visualNotes: z.string().trim().optional(),
      speakerNotes: z.string().trim().optional(),
      referenceIds: z.array(z.string()).optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '编辑 PPT 页面', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const slides = [...p.deckSlides].sort((a, b) => a.orderIndex - b.orderIndex)
      let idx = -1
      if (args.slideId) idx = slides.findIndex((s) => s.id === args.slideId)
      else if (args.pageNumber !== undefined && args.pageNumber <= slides.length) idx = args.pageNumber - 1

      let savedSlide: DeckSlide
      let isNew = false
      if (idx >= 0) {
        const prev = slides[idx]
        savedSlide = {
          ...prev,
          slideType: args.slideType ?? prev.slideType,
          title: args.title ?? prev.title,
          subtitle: args.subtitle ?? prev.subtitle,
          keyMessage: args.keyMessage ?? prev.keyMessage,
          bullets: args.bullets ?? prev.bullets,
          layoutHint: args.layoutHint ?? prev.layoutHint,
          visualNotes: args.visualNotes ?? prev.visualNotes,
          speakerNotes: args.speakerNotes ?? prev.speakerNotes,
          referenceIds: args.referenceIds ?? prev.referenceIds
        }
        slides[idx] = savedSlide
      } else {
        if (!args.title) {
          return { ok: false, label: '新增 PPT 页面', summary: '新增页面需提供 title', error: '请提供页面标题 title' }
        }
        isNew = true
        savedSlide = {
          id: `slide-${randomUUID().slice(0, 8)}`,
          orderIndex: slides.length,
          slideType: args.slideType || `第 ${slides.length + 1} 页`,
          title: args.title,
          subtitle: args.subtitle || '',
          keyMessage: args.keyMessage || '',
          bullets: args.bullets || [],
          layoutHint: args.layoutHint || '标准图文双栏排版',
          visualNotes: args.visualNotes || '',
          speakerNotes: args.speakerNotes || '',
          referenceIds: args.referenceIds || []
        }
        slides.push(savedSlide)
      }

      const reindexed = slides.map((s, i) => ({ ...s, orderIndex: i }))
      const updated = ctx.store.updateProject({ ...p, deckSlides: reindexed })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'strategy'
      })
      return {
        ok: true,
        label: `${isNew ? '新增' : '更新'} PPT 第 ${savedSlide.orderIndex + 1} 页`,
        summary: `已${isNew ? '新增' : '更新'}提案页「${savedSlide.title}」`,
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        data: { slide: savedSlide, totalSlides: reindexed.length }
      }
    }
  }),

  defineTool({
    name: 'delete_deck_slide',
    category: 'write',
    description: '删除指定 PPT 提案页（按 slideId 或 1-based pageNumber）',
    argsHint: '{ projectId?: string, projectName?: string, slideId?: string, pageNumber?: number }',
    schema: z.object({
      ...ProjectTargetFields,
      slideId: z.string().trim().optional(),
      pageNumber: z.coerce.number().int().min(1).optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '删除 PPT 页面', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const slides = [...p.deckSlides].sort((a, b) => a.orderIndex - b.orderIndex)
      const idx = args.slideId
        ? slides.findIndex((s) => s.id === args.slideId)
        : args.pageNumber !== undefined
          ? args.pageNumber - 1
          : -1
      if (idx < 0 || idx >= slides.length) {
        return { ok: false, label: '删除 PPT 页面', summary: '未找到指定页面', error: '未找到指定 PPT 页面' }
      }
      const [removed] = slides.splice(idx, 1)
      const reindexed = slides.map((s, i) => ({ ...s, orderIndex: i }))
      const updated = ctx.store.updateProject({ ...p, deckSlides: reindexed })
      ctx.state.mutated = true
      return {
        ok: true,
        label: `删除 PPT 页「${removed.title}」`,
        summary: `已删除提案页「${removed.title}」，剩余 ${reindexed.length} 页`,
        entityType: 'strategy',
        entityId: updated.id,
        entityName: updated.name,
        data: { removedSlideId: removed.id, remainingSlides: reindexed.length }
      }
    }
  }),

  // ---------- F. 03 Execution Blueprint ----------
  defineTool({
    name: 'upsert_budget_item',
    category: 'write',
    description: '新增或修改初始报价明细行，并自动汇总总价与预算红线状态',
    argsHint:
      '{ projectId?: string, projectName?: string, itemId?: string, nameMatch?: string, category?: string, name?: string, spec?: string, quantity?: number, unit?: string, unitPriceMin?: number, unitPriceMax?: number, priority?: "must"|"recommended"|"optional", notes?: string }',
    schema: z.object({
      ...ProjectTargetFields,
      itemId: z.string().trim().optional(),
      nameMatch: z.string().trim().optional(),
      category: z.string().trim().optional(),
      name: z.string().trim().optional(),
      spec: z.string().trim().optional(),
      quantity: z.coerce.number().finite().positive().optional(),
      unit: z.string().trim().optional(),
      unitPriceMin: z.coerce.number().finite().nonnegative().optional(),
      unitPriceMax: z.coerce.number().finite().nonnegative().optional(),
      priority: z.enum(['must', 'recommended', 'optional']).optional(),
      notes: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '编辑报价明细', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const list = [...p.execution.budgetItems]
      let idx = -1
      if (args.itemId) idx = list.findIndex((b) => b.id === args.itemId)
      else if (args.nameMatch) {
        const needle = args.nameMatch.toLowerCase()
        idx = list.findIndex(
          (b) => b.name.toLowerCase().includes(needle) || b.category.toLowerCase().includes(needle)
        )
      }

      let savedItem: BudgetItem
      let isNew = false
      if (idx >= 0) {
        const prev = list[idx]
        let minP = args.unitPriceMin ?? prev.unitPriceMin
        let maxP = args.unitPriceMax ?? (args.unitPriceMin !== undefined && args.unitPriceMin > prev.unitPriceMax ? args.unitPriceMin : prev.unitPriceMax)
        if (minP > maxP) [minP, maxP] = [maxP, minP]
        savedItem = {
          ...prev,
          category: args.category ?? prev.category,
          name: args.name ?? prev.name,
          spec: args.spec ?? prev.spec,
          quantity: args.quantity ?? prev.quantity,
          unit: args.unit ?? prev.unit,
          unitPriceMin: minP,
          unitPriceMax: maxP,
          priority: args.priority ?? prev.priority,
          notes: args.notes ?? prev.notes
        }
        list[idx] = savedItem
      } else {
        if (!args.name) {
          return { ok: false, label: '新增报价项', summary: '新增报价项需提供 name', error: '请提供报价项名称 name' }
        }
        isNew = true
        let minP = args.unitPriceMin ?? args.unitPriceMax ?? 5000
        let maxP = args.unitPriceMax ?? args.unitPriceMin ?? minP
        if (minP > maxP) [minP, maxP] = [maxP, minP]
        savedItem = {
          id: `bud-${randomUUID().slice(0, 8)}`,
          category: args.category || '执行制作',
          name: args.name,
          spec: args.spec || '',
          quantity: args.quantity ?? 1,
          unit: args.unit || '项',
          unitPriceMin: minP,
          unitPriceMax: maxP,
          priority: args.priority || 'must',
          notes: args.notes || ''
        }
        list.push(savedItem)
      }

      const updated = ctx.store.updateProject({
        ...p,
        execution: { ...p.execution, budgetItems: list, updatedAt: new Date().toISOString() }
      })
      const totalMin = list.reduce((s, i) => s + i.quantity * i.unitPriceMin, 0)
      const totalMax = list.reduce((s, i) => s + i.quantity * i.unitPriceMax, 0)
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'execution'
      })
      return {
        ok: true,
        label: `${isNew ? '新增' : '更新'}报价「${savedItem.name}」`,
        summary: `已${isNew ? '新增' : '更新'}报价项「${savedItem.name}」，当前总估算 ¥${totalMin.toLocaleString()}–¥${totalMax.toLocaleString()}`,
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        data: {
          item: savedItem,
          totalMin,
          totalMax,
          budgetMax: updated.budgetMax,
          overBudget: totalMax > updated.budgetMax
        }
      }
    }
  }),

  defineTool({
    name: 'delete_budget_item',
    category: 'write',
    description: '删除指定报价明细行',
    argsHint: '{ projectId?: string, projectName?: string, itemId?: string, nameMatch?: string }',
    schema: z.object({
      ...ProjectTargetFields,
      itemId: z.string().trim().optional(),
      nameMatch: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '删除报价项', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const target =
        (args.itemId && p.execution.budgetItems.find((b) => b.id === args.itemId)) ||
        (args.nameMatch &&
          p.execution.budgetItems.find((b) => b.name.toLowerCase().includes(args.nameMatch!.toLowerCase())))
      if (!target) {
        return { ok: false, label: '删除报价项', summary: '未找到指定报价项', error: '未找到匹配的报价项' }
      }
      const next = p.execution.budgetItems.filter((b) => b.id !== target.id)
      const updated = ctx.store.updateProject({
        ...p,
        execution: { ...p.execution, budgetItems: next, updatedAt: new Date().toISOString() }
      })
      ctx.state.mutated = true
      return {
        ok: true,
        label: `删除报价「${target.name}」`,
        summary: `已删除报价项「${target.name}」`,
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        data: { removedId: target.id, remainingCount: next.length }
      }
    }
  }),

  defineTool({
    name: 'upsert_material_item',
    category: 'write',
    description: '新增或修改空间点位与物料制作清单项',
    argsHint:
      '{ projectId?: string, projectName?: string, itemId?: string, itemNameMatch?: string, zoneName?: string, itemName?: string, category?: string, dimensions?: string, craftSpec?: string, quantity?: number, unit?: string, reusable?: boolean, leadTimeDays?: number, estimatedUnitPrice?: number, notes?: string }',
    schema: z.object({
      ...ProjectTargetFields,
      itemId: z.string().trim().optional(),
      itemNameMatch: z.string().trim().optional(),
      zoneName: z.string().trim().optional(),
      itemName: z.string().trim().optional(),
      category: z.string().trim().optional(),
      dimensions: z.string().trim().optional(),
      craftSpec: z.string().trim().optional(),
      quantity: z.coerce.number().finite().positive().optional(),
      unit: z.string().trim().optional(),
      reusable: z.boolean().optional(),
      leadTimeDays: z.coerce.number().int().nonnegative().optional(),
      estimatedUnitPrice: z.coerce.number().finite().nonnegative().optional(),
      notes: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '编辑物料项', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const list = [...p.execution.materials]
      let idx = -1
      if (args.itemId) idx = list.findIndex((m) => m.id === args.itemId)
      else if (args.itemNameMatch) {
        const needle = args.itemNameMatch.toLowerCase()
        idx = list.findIndex(
          (m) => m.itemName.toLowerCase().includes(needle) || m.zoneName.toLowerCase().includes(needle)
        )
      }

      let savedItem: MaterialItem
      let isNew = false
      if (idx >= 0) {
        const prev = list[idx]
        savedItem = {
          ...prev,
          zoneName: args.zoneName ?? prev.zoneName,
          itemName: args.itemName ?? prev.itemName,
          category: args.category ?? prev.category,
          dimensions: args.dimensions ?? prev.dimensions,
          craftSpec: args.craftSpec ?? prev.craftSpec,
          quantity: args.quantity ?? prev.quantity,
          unit: args.unit ?? prev.unit,
          reusable: args.reusable ?? prev.reusable,
          leadTimeDays: args.leadTimeDays ?? prev.leadTimeDays,
          estimatedUnitPrice: args.estimatedUnitPrice ?? prev.estimatedUnitPrice,
          notes: args.notes ?? prev.notes
        }
        list[idx] = savedItem
      } else {
        if (!args.itemName) {
          return { ok: false, label: '新增物料项', summary: '新增物料项需提供 itemName', error: '请提供物料名称 itemName' }
        }
        isNew = true
        savedItem = {
          id: `mat-${randomUUID().slice(0, 8)}`,
          zoneName: args.zoneName || '主展区',
          itemName: args.itemName,
          category: args.category || '空间制作',
          dimensions: args.dimensions || '待现场复尺',
          craftSpec: args.craftSpec || '阻燃木作烤漆 / 标准模块工艺',
          quantity: args.quantity ?? 1,
          unit: args.unit || '套',
          reusable: args.reusable ?? p.eventType === 'roadshow',
          leadTimeDays: args.leadTimeDays ?? 7,
          estimatedUnitPrice: args.estimatedUnitPrice ?? 0,
          notes: args.notes || ''
        }
        list.push(savedItem)
      }

      const updated = ctx.store.updateProject({
        ...p,
        execution: { ...p.execution, materials: list, updatedAt: new Date().toISOString() }
      })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'execution'
      })
      return {
        ok: true,
        label: `${isNew ? '新增' : '更新'}物料「${savedItem.itemName}」`,
        summary: `已${isNew ? '新增' : '更新'}物料「${savedItem.itemName}」（${savedItem.quantity}${savedItem.unit}）`,
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        data: { item: savedItem, totalMaterials: list.length }
      }
    }
  }),

  defineTool({
    name: 'delete_material_item',
    category: 'write',
    description: '删除指定点位物料项',
    argsHint: '{ projectId?: string, projectName?: string, itemId?: string, itemNameMatch?: string }',
    schema: z.object({
      ...ProjectTargetFields,
      itemId: z.string().trim().optional(),
      itemNameMatch: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '删除物料项', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const target =
        (args.itemId && p.execution.materials.find((m) => m.id === args.itemId)) ||
        (args.itemNameMatch &&
          p.execution.materials.find((m) =>
            m.itemName.toLowerCase().includes(args.itemNameMatch!.toLowerCase())
          ))
      if (!target) {
        return { ok: false, label: '删除物料项', summary: '未找到指定物料项', error: '未找到匹配的物料项' }
      }
      const next = p.execution.materials.filter((m) => m.id !== target.id)
      const updated = ctx.store.updateProject({
        ...p,
        execution: { ...p.execution, materials: next, updatedAt: new Date().toISOString() }
      })
      ctx.state.mutated = true
      return {
        ok: true,
        label: `删除物料「${target.itemName}」`,
        summary: `已删除物料「${target.itemName}」`,
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        data: { removedId: target.id, remainingCount: next.length }
      }
    }
  }),

  defineTool({
    name: 'upsert_milestone',
    category: 'write',
    description: '新增或修改倒排排期里程碑节点',
    argsHint:
      '{ projectId?: string, projectName?: string, milestoneId?: string, titleMatch?: string, phase?: string, title?: string, daysBeforeEvent?: number, ownerRole?: string, deliverable?: string, riskWarning?: string }',
    schema: z.object({
      ...ProjectTargetFields,
      milestoneId: z.string().trim().optional(),
      titleMatch: z.string().trim().optional(),
      phase: z.string().trim().optional(),
      title: z.string().trim().optional(),
      daysBeforeEvent: z.coerce.number().int().nonnegative().optional(),
      ownerRole: z.string().trim().optional(),
      deliverable: z.string().trim().optional(),
      riskWarning: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '编辑倒排节点', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const list = [...p.execution.milestones]
      let idx = -1
      if (args.milestoneId) idx = list.findIndex((m) => m.id === args.milestoneId)
      else if (args.titleMatch) {
        const needle = args.titleMatch.toLowerCase()
        idx = list.findIndex(
          (m) => m.title.toLowerCase().includes(needle) || m.phase.toLowerCase().includes(needle)
        )
      }

      let savedMs: TimelineMilestone
      let isNew = false
      if (idx >= 0) {
        const prev = list[idx]
        savedMs = {
          ...prev,
          phase: args.phase ?? prev.phase,
          title: args.title ?? prev.title,
          daysBeforeEvent: args.daysBeforeEvent ?? prev.daysBeforeEvent,
          ownerRole: args.ownerRole ?? prev.ownerRole,
          deliverable: args.deliverable ?? prev.deliverable,
          riskWarning: args.riskWarning ?? prev.riskWarning
        }
        list[idx] = savedMs
      } else {
        if (!args.title) {
          return { ok: false, label: '新增倒排节点', summary: '新增节点需提供 title', error: '请提供里程碑名称 title' }
        }
        isNew = true
        savedMs = {
          id: `ms-${randomUUID().slice(0, 8)}`,
          phase: args.phase || '筹备阶段',
          title: args.title,
          daysBeforeEvent: args.daysBeforeEvent ?? 10,
          ownerRole: args.ownerRole || 'AE',
          deliverable: args.deliverable || '',
          riskWarning: args.riskWarning || ''
        }
        list.push(savedMs)
      }

      const sorted = list.sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent)
      const updated = ctx.store.updateProject({
        ...p,
        execution: { ...p.execution, milestones: sorted, updatedAt: new Date().toISOString() }
      })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        action: 'updated',
        stage: 'execution'
      })
      return {
        ok: true,
        label: `${isNew ? '新增' : '更新'}里程碑「${savedMs.title}」`,
        summary: `已${isNew ? '新增' : '更新'}倒排节点 D-${savedMs.daysBeforeEvent}「${savedMs.title}」`,
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        data: { milestone: savedMs, totalMilestones: sorted.length }
      }
    }
  }),

  defineTool({
    name: 'delete_milestone',
    category: 'write',
    description: '删除指定倒排里程碑节点',
    argsHint: '{ projectId?: string, projectName?: string, milestoneId?: string, titleMatch?: string }',
    schema: z.object({
      ...ProjectTargetFields,
      milestoneId: z.string().trim().optional(),
      titleMatch: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '删除里程碑', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const p = pRes.project
      const target =
        (args.milestoneId && p.execution.milestones.find((m) => m.id === args.milestoneId)) ||
        (args.titleMatch &&
          p.execution.milestones.find((m) => m.title.toLowerCase().includes(args.titleMatch!.toLowerCase())))
      if (!target) {
        return { ok: false, label: '删除里程碑', summary: '未找到指定里程碑', error: '未找到匹配的倒排节点' }
      }
      const next = p.execution.milestones.filter((m) => m.id !== target.id)
      const updated = ctx.store.updateProject({
        ...p,
        execution: { ...p.execution, milestones: next, updatedAt: new Date().toISOString() }
      })
      ctx.state.mutated = true
      return {
        ok: true,
        label: `删除里程碑「${target.title}」`,
        summary: `已删除倒排节点「${target.title}」`,
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        data: { removedId: target.id, remainingCount: next.length }
      }
    }
  }),

  defineTool({
    name: 'update_execution_notes',
    category: 'write',
    description: '更新落地执行阶段的总体说明备注',
    argsHint: '{ projectId?: string, projectName?: string, summaryNotes: string }',
    schema: z.object({
      ...ProjectTargetFields,
      summaryNotes: z.string().max(4000)
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '更新执行备注', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const updated = ctx.store.updateProject({
        ...pRes.project,
        execution: {
          ...pRes.project.execution,
          summaryNotes: args.summaryNotes,
          updatedAt: new Date().toISOString()
        }
      })
      ctx.state.mutated = true
      return {
        ok: true,
        label: `更新执行备注 · ${updated.name}`,
        summary: '已更新报价与落地总说明',
        entityType: 'execution',
        entityId: updated.id,
        entityName: updated.name,
        data: { summaryNotes: updated.execution.summaryNotes }
      }
    }
  }),

  // ---------- G. Library & Web Research ----------
  defineTool({
    name: 'list_library_items',
    category: 'read',
    description: '查询个人灵感资产库条目（支持关键词、分类、精选、客户、项目筛选）',
    argsHint:
      '{ query?: string, category?: "spatial"|"facade"|"interaction"|"lighting"|"graphic"|"strategy"|"other", starredOnly?: boolean, clientId?: string, clientName?: string, projectId?: string, projectName?: string, limit?: number }',
    schema: z.object({
      query: z.string().trim().optional(),
      category: LibraryCategorySchema.optional(),
      starredOnly: z.boolean().optional(),
      ...ClientTargetFields,
      ...ProjectTargetFields,
      limit: z.coerce.number().int().min(1).max(50).optional().default(20)
    }),
    async execute(args, ctx) {
      let filterClientId: string | undefined
      if (args.clientId || args.clientName) {
        const c = resolveClient(ctx.store, args)
        if (c.client) filterClientId = c.client.id
      }
      let filterProjectId: string | undefined
      if (args.projectId || args.projectName) {
        const p = resolveProject(ctx.store, args, ctx)
        if (p.project) filterProjectId = p.project.id
      }
      const q = args.query?.toLowerCase()
      const matched = ctx.store
        .listLibraryItems()
        .filter((item) => {
          if (args.category && item.category !== args.category) return false
          if (args.starredOnly && !item.isStarred) return false
          if (filterClientId && !item.linkedClientIds.includes(filterClientId)) return false
          if (filterProjectId && !item.linkedProjectIds.includes(filterProjectId)) return false
          if (q) {
            const hay = [item.title, item.description, item.brandName, item.summaryNotes, ...item.tags, ...item.highlights]
              .join(' ')
              .toLowerCase()
            if (!hay.includes(q)) return false
          }
          return true
        })
        .slice(0, args.limit)
        .map((i) => ({
          id: i.id,
          title: i.title,
          kind: i.kind,
          category: i.category,
          brandName: i.brandName,
          tags: i.tags,
          isStarred: i.isStarred,
          sourceUrl: i.sourceUrl,
          thoughtCount: i.thoughtLog.length,
          linkedClientIds: i.linkedClientIds,
          linkedProjectIds: i.linkedProjectIds
        }))

      return {
        ok: true,
        label: '查询灵感资产库',
        summary: `匹配到 ${matched.length} 条资产`,
        entityType: 'library',
        data: { count: matched.length, items: matched }
      }
    }
  }),

  defineTool({
    name: 'get_library_item',
    category: 'read',
    description: '读取指定灵感资产的完整详情（含笔记、想法时间线、摘录与来源链接）',
    argsHint: '{ itemId?: string, title?: string }',
    schema: z.object({
      itemId: z.string().trim().optional(),
      title: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const res = resolveLibraryItem(ctx.store, args)
      if (!res.item) {
        return { ok: false, label: '读取资产详情', summary: res.error || '未找到资产', error: res.error }
      }
      return {
        ok: true,
        label: `读取资产「${res.item.title}」`,
        summary: `${res.item.category} · ${res.item.thoughtLog.length} 条想法`,
        entityType: 'library',
        entityId: res.item.id,
        entityName: res.item.title,
        data: { item: res.item }
      }
    }
  }),

  defineTool({
    name: 'create_library_item',
    category: 'write',
    description: '新增个人灵感资产（提供 url 自动抓网页剪藏，否则创建灵感笔记）',
    argsHint:
      '{ title?: string, url?: string, description?: string, category?: "spatial"|"facade"|"interaction"|"lighting"|"graphic"|"strategy"|"other", tags?: string[], highlights?: string[], summaryNotes?: string, brandName?: string, linkedClientIds?: string[], linkedClientNames?: string[], linkedProjectIds?: string[], linkedProjectNames?: string[], isStarred?: boolean }',
    schema: z.object({
      title: z.string().trim().max(200).optional(),
      url: z.string().trim().max(2048).optional(),
      description: z.string().max(2000).optional(),
      category: LibraryCategorySchema.optional().default('spatial'),
      tags: StringListInput,
      highlights: StringListInput,
      summaryNotes: z.string().max(20000).optional(),
      brandName: z.string().max(120).optional(),
      linkedClientIds: z.array(z.string()).optional().default([]),
      linkedClientNames: z.array(z.string()).optional().default([]),
      linkedProjectIds: z.array(z.string()).optional().default([]),
      linkedProjectNames: z.array(z.string()).optional().default([]),
      isStarred: z.boolean().optional().default(false)
    }),
    async execute(args, ctx) {
      const clientIds = new Set(args.linkedClientIds)
      for (const cname of args.linkedClientNames) {
        const c = resolveClient(ctx.store, { clientName: cname })
        if (c.client) clientIds.add(c.client.id)
      }
      const projectIds = new Set(args.linkedProjectIds)
      for (const pname of args.linkedProjectNames) {
        const p = resolveProject(ctx.store, { projectName: pname }, ctx)
        if (p.project) projectIds.add(p.project.id)
      }

      const defaults = {
        category: args.category,
        tags: normalizeStringList(args.tags),
        highlights: normalizeStringList(args.highlights),
        summaryNotes: args.summaryNotes,
        brandName: args.brandName,
        linkedClientIds: [...clientIds],
        linkedProjectIds: [...projectIds],
        isStarred: args.isStarred
      }

      let item: LibraryItem
      if (args.url) {
        const res = await ctx.store.createLibraryItemFromUrl({
          url: args.url,
          title: args.title,
          description: args.description,
          defaults
        })
        item = res.item
      } else {
        if (!args.title) {
          return { ok: false, label: '创建灵感资产', summary: '请提供标题 title 或链接 url', error: '创建笔记资产需提供 title' }
        }
        item = ctx.store.saveLibraryItem({
          kind: 'note',
          title: args.title,
          description: args.description,
          ...defaults
        })
      }

      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'library',
        entityId: item.id,
        entityName: item.title,
        action: 'created'
      })
      return {
        ok: true,
        label: `收藏资产「${item.title}」`,
        summary: `已写入灵感资产库「${item.title}」`,
        entityType: 'library',
        entityId: item.id,
        entityName: item.title,
        data: { item: { id: item.id, title: item.title, kind: item.kind, category: item.category } }
      }
    }
  }),

  defineTool({
    name: 'update_library_item',
    category: 'write',
    description: '更新已有灵感资产的标题、笔记、标签、精选状态或关联客户/项目',
    argsHint:
      '{ itemId?: string, titleMatch?: string, title?: string, description?: string, category?: string, tags?: string[], highlights?: string[], summaryNotes?: string, brandName?: string, isStarred?: boolean, linkedClientIds?: string[], linkedProjectIds?: string[] }',
    schema: z.object({
      itemId: z.string().trim().optional(),
      titleMatch: z.string().trim().optional(),
      title: z.string().trim().max(200).optional(),
      description: z.string().max(2000).optional(),
      category: LibraryCategorySchema.optional(),
      tags: StringListInput,
      highlights: StringListInput,
      summaryNotes: z.string().max(20000).optional(),
      brandName: z.string().max(120).optional(),
      isStarred: z.boolean().optional(),
      linkedClientIds: z.array(z.string()).optional(),
      linkedProjectIds: z.array(z.string()).optional()
    }),
    async execute(args, ctx) {
      const res = resolveLibraryItem(ctx.store, { itemId: args.itemId, title: args.titleMatch })
      if (!res.item) {
        return { ok: false, label: '更新资产', summary: res.error || '未找到资产', error: res.error }
      }
      const saved = ctx.store.saveLibraryItem({
        id: res.item.id,
        title: args.title,
        description: args.description,
        category: args.category,
        tags: args.tags !== undefined ? normalizeStringList(args.tags) : undefined,
        highlights: args.highlights !== undefined ? normalizeStringList(args.highlights) : undefined,
        summaryNotes: args.summaryNotes,
        brandName: args.brandName,
        isStarred: args.isStarred,
        linkedClientIds: args.linkedClientIds,
        linkedProjectIds: args.linkedProjectIds
      })
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'library',
        entityId: saved.id,
        entityName: saved.title,
        action: 'updated'
      })
      return {
        ok: true,
        label: `更新资产「${saved.title}」`,
        summary: `已更新资产「${saved.title}」`,
        entityType: 'library',
        entityId: saved.id,
        entityName: saved.title,
        data: { item: { id: saved.id, title: saved.title, isStarred: saved.isStarred, tags: saved.tags } }
      }
    }
  }),

  defineTool({
    name: 'add_library_thought',
    category: 'write',
    description: '向指定灵感资产追加一条想法记录',
    argsHint: '{ itemId?: string, titleMatch?: string, content: string }',
    schema: z.object({
      itemId: z.string().trim().optional(),
      titleMatch: z.string().trim().optional(),
      content: z.string().trim().min(1).max(4000)
    }),
    async execute(args, ctx) {
      const res = resolveLibraryItem(ctx.store, { itemId: args.itemId, title: args.titleMatch })
      if (!res.item) {
        return { ok: false, label: '记录资产想法', summary: res.error || '未找到资产', error: res.error }
      }
      const saved = ctx.store.addLibraryThought(res.item.id, args.content)
      ctx.state.mutated = true
      return {
        ok: true,
        label: `追加想法 · ${saved.title}`,
        summary: `已为「${saved.title}」记录 1 条想法`,
        entityType: 'library',
        entityId: saved.id,
        entityName: saved.title,
        data: { itemId: saved.id, thoughtCount: saved.thoughtLog.length }
      }
    }
  }),

  defineTool({
    name: 'delete_library_item',
    category: 'write',
    destructive: true,
    description: '删除指定资产库条目（仅当用户明确要求删除时调用，需传入 confirm: true）',
    argsHint: '{ itemId?: string, titleMatch?: string, confirm: true }',
    schema: z.object({
      itemId: z.string().trim().optional(),
      titleMatch: z.string().trim().optional(),
      confirm: z.boolean()
    }),
    async execute(args, ctx) {
      if (!args.confirm) {
        return {
          ok: false,
          label: '删除资产',
          summary: '删除操作需要 confirm: true',
          error: '请先向用户确认删除意图并传入 confirm: true'
        }
      }
      const res = resolveLibraryItem(ctx.store, { itemId: args.itemId, title: args.titleMatch })
      if (!res.item) {
        return { ok: false, label: '删除资产', summary: res.error || '未找到资产', error: res.error }
      }
      const { id, title } = res.item
      ctx.store.deleteLibraryItem(id)
      ctx.state.mutated = true
      ctx.state.touchedEntities.push({
        entityType: 'library',
        entityId: id,
        entityName: title,
        action: 'deleted'
      })
      return {
        ok: true,
        label: `删除资产「${title}」`,
        summary: `已从资产库删除「${title}」`,
        entityType: 'library',
        entityId: id,
        entityName: title,
        data: { deletedItemId: id }
      }
    }
  }),

  defineTool({
    name: 'link_library_to_project',
    category: 'write',
    description: '将资产库条目引用到指定项目的策略灵感参考板',
    argsHint: '{ itemId?: string, titleMatch?: string, projectId?: string, projectName?: string, linkedZone?: string, category?: "spatial"|"facade"|"interaction"|"lighting"|"graphic" }',
    schema: z.object({
      itemId: z.string().trim().optional(),
      titleMatch: z.string().trim().optional(),
      ...ProjectTargetFields,
      linkedZone: z.string().trim().optional(),
      category: ReferenceCategorySchema.optional()
    }),
    async execute(args, ctx) {
      const iRes = resolveLibraryItem(ctx.store, { itemId: args.itemId, title: args.titleMatch })
      if (!iRes.item) {
        return { ok: false, label: '关联资产至项目', summary: iRes.error || '未找到资产', error: iRes.error }
      }
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '关联资产至项目', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const res = ctx.store.addLibraryItemToProject({
        libraryItemId: iRes.item.id,
        projectId: pRes.project.id,
        linkedZone: args.linkedZone,
        category: args.category
      })
      ctx.state.mutated = true
      return {
        ok: true,
        label: `引用资产至「${res.project.name}」`,
        summary: `已将「${res.item.title}」加入项目「${res.project.name}」灵感板`,
        entityType: 'project',
        entityId: res.project.id,
        entityName: res.project.name,
        data: { projectId: res.project.id, itemId: res.item.id, referenceId: res.reference.id }
      }
    }
  }),

  defineTool({
    name: 'search_web_references',
    category: 'read',
    description: '联网检索公开空间/展陈参考图，可选直接缓存前几张到指定项目灵感板',
    argsHint: '{ query: string, cacheToProject?: boolean, cacheCount?: number, projectId?: string, projectName?: string, category?: "spatial"|"facade"|"interaction"|"lighting"|"graphic", linkedZone?: string }',
    schema: z.object({
      query: z.string().trim().min(1),
      cacheToProject: z.boolean().optional().default(false),
      cacheCount: z.coerce.number().int().min(1).max(3).optional().default(1),
      ...ProjectTargetFields,
      category: ReferenceCategorySchema.optional().default('spatial'),
      linkedZone: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      const candidates = await ctx.research.searchWebReferences(args.query)
      const cachedRefs: ReferenceItem[] = []
      if (args.cacheToProject && candidates.length > 0) {
        const pRes = resolveProject(ctx.store, args, ctx)
        if (pRes.project) {
          const assetsDir = ctx.store.getProjectAssetsDir(pRes.project.id)
          for (const cand of candidates.slice(0, args.cacheCount)) {
            const dl = await ctx.research.downloadImageToAssets(
              pRes.project.slug,
              assetsDir,
              cand.thumbnailUrl || cand.imageUrl
            )
            cachedRefs.push({
              id: `ref-${randomUUID()}`,
              type: 'visual_ref',
              title: cand.title,
              sourceName: cand.sourceName,
              sourceUrl: cand.sourceUrl,
              imageUrl: dl?.imageUrl || '',
              localAssetUrl: dl?.localAssetUrl || '',
              localImagePath: dl?.localImagePath || '',
              category: args.category,
              highlights: [`围绕「${args.query}」检索收录的空间参考`],
              tags: cand.tags.length > 0 ? cand.tags : ['网络参考图'],
              linkedZone: args.linkedZone || '',
              isStarred: false
            })
          }
          const latest = ctx.store.getProject(pRes.project.id)
          if (latest && cachedRefs.length > 0) {
            ctx.store.updateProject({
              ...latest,
              references: [...cachedRefs, ...latest.references]
            })
            ctx.state.mutated = true
          }
        }
      }
      return {
        ok: true,
        label: `检索参考图「${args.query}」`,
        summary:
          cachedRefs.length > 0
            ? `找到 ${candidates.length} 张参考图，已缓存 ${cachedRefs.length} 张至项目灵感板`
            : `找到 ${candidates.length} 张公开参考图`,
        entityType: 'strategy',
        data: {
          count: candidates.length,
          cachedCount: cachedRefs.length,
          candidates: candidates.slice(0, 6).map((c) => ({
            title: c.title,
            sourceName: c.sourceName,
            sourceUrl: c.sourceUrl,
            tags: c.tags
          }))
        }
      }
    }
  }),

  // ---------- H. Workflows, Export & Navigation ----------
  defineTool({
    name: 'run_project_capability',
    category: 'workflow',
    description: '触发项目核心结构化 AI 流水线（brief_decode 拆解 Brief / strategy_research 生成策略与 PPT / execution_plan 拆解报价物料倒排 / creative_refine 深化导图节点 / visual_generate 生成概念氛围图）',
    argsHint:
      '{ projectId?: string, projectName?: string, capability: "brief_decode"|"strategy_research"|"execution_plan"|"creative_refine"|"visual_generate", instruction?: string, directionId?: string, targetNodeId?: string, expandChildren?: boolean, linkedZone?: string }',
    schema: z.object({
      ...ProjectTargetFields,
      capability: z.enum([
        'brief_decode',
        'strategy_research',
        'execution_plan',
        'creative_refine',
        'visual_generate'
      ]),
      instruction: z.string().max(4000).optional(),
      directionId: z.string().optional(),
      targetNodeId: z.string().optional(),
      expandChildren: z.boolean().optional(),
      linkedZone: z.string().optional()
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '执行阶段流水线', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const { run, project } = await ctx.runCapability({
        projectId: pRes.project.id,
        capability: args.capability,
        instruction: args.instruction,
        directionId: args.directionId,
        targetNodeId: args.targetNodeId,
        expandChildren: args.expandChildren,
        linkedZone: args.linkedZone
      })
      ctx.state.mutated = true
      ctx.state.boundProjectId = project.id
      const artifact = buildCapabilityArtifact(project, args.capability)
      ctx.state.artifact = artifact
      ctx.state.touchedEntities.push({
        entityType: 'project',
        entityId: project.id,
        entityName: project.name,
        action: 'workflow',
        stage: artifact.stage
      })
      return {
        ok: true,
        label: `${artifact.title} · ${project.name}`,
        summary: run.summary || artifact.meta,
        entityType: 'project',
        entityId: project.id,
        entityName: project.name,
        data: {
          projectId: project.id,
          projectName: project.name,
          capability: args.capability,
          summary: run.summary,
          artifact
        }
      }
    }
  }),

  defineTool({
    name: 'export_project_deliverable',
    category: 'workflow',
    description: '将项目成果直接导出到项目本地 exports 目录（支持 pptx / xlsx / markdown，不弹窗阻塞）',
    argsHint: '{ projectId?: string, projectName?: string, format: "pptx"|"xlsx"|"markdown" }',
    schema: z.object({
      ...ProjectTargetFields,
      format: z.enum(['pptx', 'xlsx', 'markdown'])
    }),
    async execute(args, ctx) {
      const pRes = resolveProject(ctx.store, args, ctx)
      if (!pRes.project) {
        return { ok: false, label: '导出交付物', summary: pRes.error || '未找到项目', error: pRes.error }
      }
      const project = pRes.project
      const client = project.clientId ? ctx.store.getClient(project.clientId) : undefined
      const exportsDir = path.join(ctx.store.getProjectWorkspaceDir(project.id), 'exports')
      fs.mkdirSync(exportsDir, { recursive: true })
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const ext = args.format === 'markdown' ? 'md' : args.format
      const suffix = args.format === 'pptx' ? 'proposal' : args.format === 'xlsx' ? 'budget-materials' : 'strategy'
      const filePath = path.join(exportsDir, `${project.slug}-${suffix}-${stamp}.${ext}`)

      if (args.format === 'pptx') {
        await generatePptxFile(project, client, filePath, (fileName) =>
          ctx.store.resolveAssetFilePath(project.slug, fileName)
        )
      } else if (args.format === 'xlsx') {
        await generateXlsxFile(project, filePath)
      } else {
        const md = generateMarkdownOutline(project, client)
        fs.writeFileSync(filePath, md, 'utf-8')
      }

      ctx.state.touchedEntities.push({
        entityType: 'export',
        entityId: project.id,
        entityName: path.basename(filePath),
        action: 'exported'
      })
      return {
        ok: true,
        label: `导出 ${ext.toUpperCase()} · ${project.name}`,
        summary: `已导出至 ${path.basename(filePath)}`,
        entityType: 'export',
        entityId: project.id,
        entityName: path.basename(filePath),
        data: { format: args.format, filePath, fileName: path.basename(filePath) }
      }
    }
  }),

  defineTool({
    name: 'navigate_to',
    category: 'navigation',
    description: '跳转应用界面到指定视图（仅当用户明确要求打开/跳转/查看某个页面时调用）',
    argsHint:
      '{ section: "agent"|"projects"|"clients"|"library"|"settings"|"project-workspace", projectId?: string, projectName?: string, stage?: "brief"|"strategy"|"execution", strategySubView?: "directions"|"mindmap"|"moodboard"|"deck"|"outline", executionSubView?: "budget"|"materials"|"timeline", clientId?: string, clientName?: string, libraryAssetId?: string }',
    schema: z.object({
      section: z.enum(['agent', 'projects', 'clients', 'library', 'settings', 'project-workspace']),
      ...ProjectTargetFields,
      stage: z.enum(['brief', 'strategy', 'execution']).optional(),
      strategySubView: z.enum(['directions', 'mindmap', 'moodboard', 'deck', 'outline']).optional(),
      executionSubView: z.enum(['budget', 'materials', 'timeline']).optional(),
      ...ClientTargetFields,
      libraryAssetId: z.string().trim().optional()
    }),
    async execute(args, ctx) {
      let projectId: string | undefined
      let targetLabel: string = args.section
      if (args.section === 'project-workspace' || args.projectId || args.projectName) {
        const pRes = resolveProject(ctx.store, args, ctx)
        if (!pRes.project && args.section === 'project-workspace') {
          return { ok: false, label: '跳转项目工作台', summary: pRes.error || '未找到项目', error: pRes.error }
        }
        if (pRes.project) {
          projectId = pRes.project.id
          targetLabel = pRes.project.name
        }
      }

      let clientId: string | undefined
      if (args.clientId || args.clientName) {
        const cRes = resolveClient(ctx.store, args)
        if (cRes.client) {
          clientId = cRes.client.id
          targetLabel = cRes.client.name
        }
      }

      const nav: AgentNavigationIntent = {
        section: args.section,
        projectId,
        stage: args.stage as ProjectStage | undefined,
        strategySubView: args.strategySubView as StrategySubView | undefined,
        executionSubView: args.executionSubView as ExecutionSubView | undefined,
        clientId,
        libraryAssetId: args.libraryAssetId
      }
      ctx.state.navigation = nav
      return {
        ok: true,
        label: `打开界面 · ${targetLabel}`,
        summary: `已准备跳转至「${targetLabel}」`,
        entityType: 'workspace',
        data: { navigation: nav }
      }
    }
  })
]

const TOOL_MAP = new Map<string, ErasedAgentToolDefinition>(
  AGENT_TOOL_DEFINITIONS.map((t) => [t.name, t])
)

export function listAgentToolDescriptors(): AgentToolDescriptor[] {
  return AGENT_TOOL_DEFINITIONS.map((t) => ({
    name: t.name,
    category: t.category,
    description: t.description,
    destructive: t.destructive
  }))
}

export function renderAgentToolsCatalogForPrompt(): string {
  const groups: Array<{ title: string; filter: (t: ErasedAgentToolDefinition) => boolean }> = [
    { title: '工作空间与全局检索', filter: (t) => ['get_workspace_overview', 'search_workspace'].includes(t.name) },
    {
      title: '客户大脑 (CRUD)',
      filter: (t) => ['list_clients', 'get_client', 'create_client', 'update_client', 'delete_client'].includes(t.name)
    },
    {
      title: '活动项目 (CRUD)',
      filter: (t) => ['list_projects', 'get_project', 'create_project', 'update_project', 'delete_project'].includes(t.name)
    },
    { title: '01 Brief 对齐', filter: (t) => ['update_brief', 'upsert_alignment_question'].includes(t.name) },
    {
      title: '02 策略工坊（方向 / 导图 / PPT）',
      filter: (t) =>
        ['set_primary_strategy', 'update_strategy_direction', 'upsert_mindmap_node', 'delete_mindmap_node', 'upsert_deck_slide', 'delete_deck_slide'].includes(
          t.name
        )
    },
    {
      title: '03 落地执行（报价 / 物料 / 倒排）',
      filter: (t) =>
        ['upsert_budget_item', 'delete_budget_item', 'upsert_material_item', 'delete_material_item', 'upsert_milestone', 'delete_milestone', 'update_execution_notes'].includes(
          t.name
        )
    },
    {
      title: '灵感资产库与参考检索',
      filter: (t) => t.name.includes('library') || t.name === 'search_web_references'
    },
    {
      title: '阶段 AI 流水线 / 导出 / 页面跳转',
      filter: (t) => ['run_project_capability', 'export_project_deliverable', 'navigate_to'].includes(t.name)
    }
  ]

  const lines: string[] = []
  for (const g of groups) {
    const tools = AGENT_TOOL_DEFINITIONS.filter(g.filter)
    if (tools.length === 0) continue
    lines.push(`### ${g.title}`)
    for (const t of tools) {
      lines.push(`- \`${t.name}\` ${t.argsHint} — ${t.description}`)
    }
  }
  return lines.join('\n')
}

export async function executeAgentToolCall(
  toolName: string,
  rawArgs: Record<string, unknown>,
  ctx: AgentToolContext
): Promise<{ outcome: ToolExecutionOutcome; record: AgentToolCallRecord }> {
  const def = TOOL_MAP.get(toolName)
  const callId = `tc-${randomUUID().slice(0, 8)}`

  if (!def) {
    const error = `未知工具「${toolName}」，请从已声明的工具清单中选择`
    const record: AgentToolCallRecord = {
      id: callId,
      toolName,
      label: `未知工具 ${toolName}`,
      category: 'read',
      status: 'error',
      summary: error
    }
    ctx.state.toolCalls.push(record)
    return { outcome: { ok: false, label: record.label, summary: error, error }, record }
  }

  ctx.emit({
    type: 'tool_call',
    toolName: def.name,
    summary: `正在执行：${def.description.split('（')[0]}…`
  })

  const parsed = def.schema.safeParse(rawArgs ?? {})
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'args'}: ${i.message}`)
      .join('；')
    const error = `参数校验失败：${detail}`
    const record: AgentToolCallRecord = {
      id: callId,
      toolName: def.name,
      label: def.name,
      category: def.category,
      status: 'error',
      summary: error
    }
    ctx.state.toolCalls.push(record)
    ctx.emit({ type: 'tool_result', toolName: def.name, summary: error })
    return { outcome: { ok: false, label: def.name, summary: error, error }, record }
  }

  try {
    const outcome = await def.execute(parsed.data, ctx)
    const record: AgentToolCallRecord = {
      id: callId,
      toolName: def.name,
      label: outcome.label,
      category: def.category,
      status: outcome.ok ? 'success' : 'error',
      summary: outcome.summary,
      entityType: outcome.entityType,
      entityId: outcome.entityId,
      entityName: outcome.entityName
    }
    ctx.state.toolCalls.push(record)
    ctx.emit({ type: 'tool_result', toolName: def.name, summary: outcome.summary })
    return { outcome, record }
  } catch (err) {
    const message = err instanceof Error ? err.message : '工具执行异常'
    const record: AgentToolCallRecord = {
      id: callId,
      toolName: def.name,
      label: def.name,
      category: def.category,
      status: 'error',
      summary: message
    }
    ctx.state.toolCalls.push(record)
    ctx.emit({ type: 'tool_result', toolName: def.name, summary: `失败：${message}` })
    return { outcome: { ok: false, label: def.name, summary: message, error: message }, record }
  }
}
