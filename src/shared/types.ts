import { z } from 'zod'
import { isPublicHttpHost, parseHttpUrl } from './publicHttpUrl'

export const MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024

export const EventTypeSchema = z.enum(['popup', 'roadshow', 'booth'])
export type EventType = z.infer<typeof EventTypeSchema>
export type ProjectStage = 'brief' | 'strategy' | 'execution'
export type StrategySubView = 'directions' | 'mindmap' | 'moodboard' | 'deck' | 'outline'
export type ExecutionSubView = 'budget' | 'materials' | 'timeline'

export type AICapability =
  | 'agent_chat'
  | 'brief_decode'
  | 'strategy_research'
  | 'creative_refine'
  | 'visual_generate'
  | 'execution_plan'

export const AIProviderKindSchema = z.enum([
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
export type AIProviderKind = z.infer<typeof AIProviderKindSchema>

export const ClientCooperationStatusSchema = z.enum(['active', 'pitching', 'prospect', 'paused'])
export type ClientCooperationStatus = z.infer<typeof ClientCooperationStatusSchema>

export const StakeholderDecisionPowerSchema = z.enum([
  'final',
  'key_influencer',
  'executor',
  'procurement'
])
export type StakeholderDecisionPower = z.infer<typeof StakeholderDecisionPowerSchema>

export const StakeholderProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  aestheticPref: z.string().default(''),
  coreConcern: z.string().default(''),
  decisionPower: StakeholderDecisionPowerSchema.optional(),
  contactInfo: z.string().default(''),
  communicationStyle: z.string().default(''),
  taboos: z.string().default('')
})
export type StakeholderProfile = z.infer<typeof StakeholderProfileSchema>

export const BrandColorSwatchSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  hex: z.string(),
  usage: z.string().default('')
})
export type BrandColorSwatch = z.infer<typeof BrandColorSwatchSchema>

export const ClientChannelSchema = z.object({
  id: z.string().min(1),
  platform: z.string(),
  handle: z.string(),
  url: z.string().default('')
})
export type ClientChannel = z.infer<typeof ClientChannelSchema>

export const ClientCompetitorSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  positioning: z.string().default(''),
  note: z.string().default('')
})
export type ClientCompetitor = z.infer<typeof ClientCompetitorSchema>

export const ClientReferenceLinkCategorySchema = z.enum([
  'vi',
  'brief',
  'website',
  'social',
  'report',
  'competitor',
  'other'
])
export type ClientReferenceLinkCategory = z.infer<typeof ClientReferenceLinkCategorySchema>

export const ClientReferenceLinkSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  category: ClientReferenceLinkCategorySchema.default('other'),
  url: z.string().default(''),
  note: z.string().default(''),
  addedAt: z.string().default('')
})
export type ClientReferenceLink = z.infer<typeof ClientReferenceLinkSchema>

export const ClientCaseOwnershipSchema = z.enum(['ours', 'external', 'inhouse'])
export type ClientCaseOwnership = z.infer<typeof ClientCaseOwnershipSchema>

export const ClientCaseEventTypeSchema = z.enum(['popup', 'roadshow', 'booth', 'other'])
export type ClientCaseEventType = z.infer<typeof ClientCaseEventTypeSchema>

export const ClientPastCaseSchema = z.object({
  id: z.string().min(1),
  ownership: ClientCaseOwnershipSchema.default('external'),
  agencyName: z.string().default(''),
  title: z.string(),
  eventType: ClientCaseEventTypeSchema.default('popup'),
  date: z.string().default(''),
  city: z.string().default(''),
  venue: z.string().default(''),
  areaSqm: z.number().nonnegative().optional(),
  budgetRange: z.string().default(''),
  themeAndConcept: z.string().default(''),
  highlights: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  outcomeMetrics: z.string().default(''),
  clientFeedback: z.string().default(''),
  takeawaysForUs: z.string().default(''),
  sourceUrl: z.string().default(''),
  imageUrl: z.string().default(''),
  coverFileName: z.string().default(''),
  localAssetUrl: z.string().default(''),
  localImagePath: z.string().default(''),
  linkedProjectId: z.string().optional(),
  linkedLibraryItemIds: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  rating: z.number().int().min(1).max(5).optional(),
  createdAt: z.string().default(''),
  updatedAt: z.string().default('')
})
export type ClientPastCase = z.infer<typeof ClientPastCaseSchema>

export const ClientRecommendedThemeSchema = z.object({
  title: z.string(),
  eventType: EventTypeSchema.default('popup'),
  angle: z.string(),
  whyItFits: z.string()
})
export type ClientRecommendedTheme = z.infer<typeof ClientRecommendedThemeSchema>

export const ClientBrandAnalysisSchema = z.object({
  generatedAt: z.string(),
  providerUsed: AIProviderKindSchema.default('builtin-demo'),
  focusInstruction: z.string().default(''),
  executiveSummary: z.string(),
  brandPatternInsights: z.array(z.string()).default([]),
  whatWorked: z.array(z.string()).default([]),
  pitfallsAndSaturation: z.array(z.string()).default([]),
  opportunityGaps: z.array(z.string()).default([]),
  budgetAndExecutionAdvice: z.array(z.string()).default([]),
  stakeholderPitchStrategy: z.array(z.string()).default([]),
  competitorDiffHints: z.array(z.string()).default([]),
  recommendedNextThemes: z.array(ClientRecommendedThemeSchema).default([])
})
export type ClientBrandAnalysis = z.infer<typeof ClientBrandAnalysisSchema>

export const ClientProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  englishName: z.string().default(''),
  industry: z.string(),
  brandTier: z.string().default(''),
  cooperationStatus: ClientCooperationStatusSchema.default('active'),
  positioning: z.string().default(''),
  coreProducts: z.array(z.string()).default([]),
  brandTone: z.array(z.string()).default([]),
  visualKeywords: z.array(z.string()).default([]),
  brandColors: z.array(BrandColorSwatchSchema).default([]),
  targetAudience: z.string().default(''),
  preferredEventTypes: z.array(EventTypeSchema).default([]),
  typicalBudgetRange: z.string().default(''),
  preferredCities: z.array(z.string()).default([]),
  preferredVenues: z.array(z.string()).default([]),
  channels: z.array(ClientChannelSchema).default([]),
  competitors: z.array(ClientCompetitorSchema).default([]),
  referenceLinks: z.array(ClientReferenceLinkSchema).default([]),
  stakeholders: z.array(StakeholderProfileSchema).default([]),
  redlines: z.array(z.string()).default([]),
  approvalFlow: z.string().default(''),
  notes: z.string().default(''),
  pastCases: z.array(ClientPastCaseSchema).default([]),
  brandAnalysis: ClientBrandAnalysisSchema.nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string()
})
export type ClientProfile = z.infer<typeof ClientProfileSchema>

export interface BriefAttachment {
  id: string
  name: string
  path: string
  ext: string
  addedAt: string
}

export const DecodedBriefSchema = z.object({
  summary: z.string(),
  businessGoals: z.array(z.string()),
  kpis: z.array(z.string()),
  audienceProfile: z.string(),
  coreSellingPoints: z.array(z.string()),
  mandatories: z.array(z.string()),
  constraints: z.array(z.string()),
  implicitNeeds: z.array(z.string()),
  missingGaps: z.array(z.string())
})
export type DecodedBrief = z.infer<typeof DecodedBriefSchema>

export type AlignmentSelectionMode = 'single' | 'multiple'

export const AlignmentTargetFieldSchema = z.enum([
  'budget',
  'city',
  'venueAreaSqm',
  'venueType',
  'targetDate',
  'eventType'
])
export type AlignmentTargetField = z.infer<typeof AlignmentTargetFieldSchema>

export const ProjectParameterPatchSchema = z.object({
  eventType: EventTypeSchema.optional(),
  city: z.string().trim().min(1).max(80).optional(),
  targetDate: z.string().trim().max(32).optional(),
  budgetMin: z.number().finite().nonnegative().optional(),
  budgetMax: z.number().finite().nonnegative().optional(),
  venueType: z.string().trim().min(1).max(120).optional(),
  venueAreaSqm: z.number().finite().positive().optional()
})
export type ProjectParameterPatch = z.infer<typeof ProjectParameterPatchSchema>

export const AlignmentQuestionSchema = z.object({
  id: z.string(),
  category: z.string(),
  question: z.string(),
  rationale: z.string(),
  selectionMode: z.enum(['single', 'multiple']).optional(),
  suggestedOptions: z.array(z.string()),
  targetField: AlignmentTargetFieldSchema.optional(),
  optionPatches: z.record(z.string(), ProjectParameterPatchSchema).optional(),
  selectedOptions: z.array(z.string()).default([]),
  customAnswer: z.string().default(''),
  status: z.enum(['pending', 'answered', 'ask_client']).default('pending')
})
export type AlignmentQuestion = z.infer<typeof AlignmentQuestionSchema>

export interface BriefWorkspace {
  rawText: string
  attachments: BriefAttachment[]
  decoded: DecodedBrief | null
  alignmentQuestions: AlignmentQuestion[]
  privateNotes: string
  isAligned: boolean
  alignedAt?: string
}

export const SpatialZoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  areaRatio: z.string(),
  purpose: z.string(),
  keyVisualElement: z.string(),
  craftHint: z.string()
})
export type SpatialZone = z.infer<typeof SpatialZoneSchema>

export const StrategyDirectionSchema = z.object({
  id: z.string(),
  label: z.string(),
  title: z.string(),
  positioningTag: z.string(),
  insight: z.string(),
  bigIdea: z.string(),
  slogan: z.string(),
  visualDirection: z.string(),
  toneKeywords: z.array(z.string()),
  budgetFitScore: z.number().min(1).max(100),
  budgetFitComment: z.string(),
  feasibilityNotes: z.array(z.string()),
  spatialZones: z.array(SpatialZoneSchema),
  interactionMechanics: z.array(z.string()),
  viralHooks: z.array(z.string()),
  isPrimary: z.boolean().default(false)
})
export type StrategyDirection = z.infer<typeof StrategyDirectionSchema>

export type MindmapNodeCategory =
  | 'root'
  | 'insight'
  | 'zone'
  | 'mechanic'
  | 'viral'
  | 'material'

export interface MindmapNodeItem {
  id: string
  parentId: string | null
  category: MindmapNodeCategory
  title: string
  detail: string
  sourceDirectionId?: string
  costTag?: string
  adopted: boolean
}

export interface MindmapData {
  nodes: MindmapNodeItem[]
}

export const ReferenceCategorySchema = z.enum(['spatial', 'facade', 'interaction', 'lighting', 'graphic'])
export type ReferenceCategory = z.infer<typeof ReferenceCategorySchema>

export const LibraryCategorySchema = z.enum([...ReferenceCategorySchema.options, 'strategy', 'other'])
export type LibraryCategory = z.infer<typeof LibraryCategorySchema>

export function toReferenceCategory(category: LibraryCategory): ReferenceCategory {
  return category === 'strategy' || category === 'other' ? 'spatial' : category
}

export const LibraryItemKindSchema = z.enum(['web_link', 'image', 'document', 'note'])
export type LibraryItemKind = z.infer<typeof LibraryItemKindSchema>

export const LibraryCaptureSourceSchema = z.enum([
  'manual', 'web_clip', 'file_import', 'clipboard', 'project_ref', 'seed'
])
export type LibraryCaptureSource = z.infer<typeof LibraryCaptureSourceSchema>

export const LibraryThoughtSchema = z.object({
  id: z.string().min(1),
  content: z.string().min(1).max(4000),
  createdAt: z.string(),
  updatedAt: z.string()
})
export type LibraryThought = z.infer<typeof LibraryThoughtSchema>

export const LibraryAttachmentSchema = z.object({
  storageBucket: z.enum(['media', 'files']),
  storedFileName: z.string().min(1),
  originalFileName: z.string().min(1).max(260),
  ext: z.string().default(''),
  mimeType: z.string().default(''),
  sizeBytes: z.number().int().nonnegative().default(0),
  sha256: z.string().default(''),
  localFilePath: z.string().default(''),
  parseStatus: z.enum(['none', 'parsed', 'partial', 'skipped_large', 'failed']).default('none'),
  parseNote: z.string().default('')
})
export type LibraryAttachment = z.infer<typeof LibraryAttachmentSchema>

export const LibraryOriginRefSchema = z.object({
  projectId: z.string(),
  projectName: z.string(),
  referenceId: z.string()
})
export type LibraryOriginRef = z.infer<typeof LibraryOriginRefSchema>

export const LibraryItemSchema = z.object({
  id: z.string().min(1),
  kind: LibraryItemKindSchema,
  captureSource: LibraryCaptureSourceSchema.default('manual'),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).default(''),
  category: LibraryCategorySchema.default('spatial'),
  eventTypes: z.array(EventTypeSchema).default([]),
  tags: z.array(z.string().max(40)).max(30).default([]),
  highlights: z.array(z.string().max(300)).max(20).default([]),
  summaryNotes: z.string().max(20000).default(''),
  thoughtLog: z.array(LibraryThoughtSchema).max(500).default([]),
  sourceName: z.string().max(80).default(''),
  sourceUrl: z.string().max(2048).default(''),
  webFetchStatus: z.enum(['none', 'ok', 'degraded', 'failed']).default('none'),
  webFetchNote: z.string().max(300).default(''),
  fetchedAt: z.string().optional(),
  imageUrl: z.string().max(2048).default(''),
  coverFileName: z.string().default(''),
  localAssetUrl: z.string().default(''),
  localImagePath: z.string().default(''),
  attachment: LibraryAttachmentSchema.optional(),
  extractedExcerpt: z.string().max(6000).default(''),
  linkedClientIds: z.array(z.string()).default([]),
  brandName: z.string().max(120).default(''),
  linkedProjectIds: z.array(z.string()).default([]),
  originRef: LibraryOriginRefSchema.optional(),
  isStarred: z.boolean().default(false),
  accentGradient: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string()
})
export type LibraryItem = z.infer<typeof LibraryItemSchema>

export type WebClipReasonCode =
  | 'OK' | 'INVALID_URL' | 'SSRF_BLOCKED' | 'TOO_MANY_REDIRECTS' | 'TIMEOUT'
  | 'HTTP_BLOCKED' | 'LOGIN_OR_CAPTCHA' | 'UNSUPPORTED_CONTENT_TYPE'
  | 'COVER_DOWNLOAD_FAILED' | 'NETWORK_ERROR'

export interface WebClipResult {
  status: 'ok' | 'degraded' | 'failed'
  url: string
  finalUrl?: string
  detectedKind: 'web_link' | 'image'
  title: string
  description: string
  sourceName: string
  remoteImageUrl: string
  coverCached: boolean
  httpStatus?: number
  reasonCode: WebClipReasonCode
  note: string
}

export const LibraryImportDefaultsSchema = LibraryItemSchema.pick({
  category: true, tags: true, brandName: true, linkedClientIds: true, linkedProjectIds: true,
  summaryNotes: true, isStarred: true, highlights: true, accentGradient: true
}).partial()
export type LibraryImportDefaults = z.infer<typeof LibraryImportDefaultsSchema>

const publicLibraryUrl = z.string().trim().max(2048).refine((value) => {
  if (!value) return true
  const url = parseHttpUrl(value)
  return url !== null && isPublicHttpHost(url.hostname)
}, '请提供公网 HTTP 或 HTTPS 链接')

export const SaveLibraryItemInputSchema = z.object({
  id: LibraryItemSchema.shape.id.optional(),
  kind: LibraryItemKindSchema.optional(),
  title: LibraryItemSchema.shape.title.trim().optional(),
  description: LibraryItemSchema.shape.description.removeDefault().optional(),
  eventTypes: LibraryItemSchema.shape.eventTypes.removeDefault().optional(),
  sourceName: LibraryItemSchema.shape.sourceName.removeDefault().optional(),
  sourceUrl: publicLibraryUrl.optional(),
  imageUrl: publicLibraryUrl.optional(),
  category: LibraryItemSchema.shape.category.removeDefault().optional(),
  tags: LibraryItemSchema.shape.tags.removeDefault().optional(),
  brandName: LibraryItemSchema.shape.brandName.removeDefault().optional(),
  linkedClientIds: LibraryItemSchema.shape.linkedClientIds.removeDefault().max(200).optional(),
  linkedProjectIds: LibraryItemSchema.shape.linkedProjectIds.removeDefault().max(200).optional(),
  summaryNotes: LibraryItemSchema.shape.summaryNotes.removeDefault().optional(),
  isStarred: LibraryItemSchema.shape.isStarred.removeDefault().optional(),
  highlights: LibraryItemSchema.shape.highlights.removeDefault().optional(),
  accentGradient: z.string().max(160).optional()
}).superRefine(({ id, title }, context) => {
  if (!id && !title) context.addIssue({ code: z.ZodIssueCode.custom, path: ['title'], message: '请填写资产标题' })
})
export type SaveLibraryItemInput = z.infer<typeof SaveLibraryItemInputSchema>

const libraryImageBytes = z.instanceof(Uint8Array).refine(
  (bytes) => bytes.byteLength > 0 && bytes.byteLength <= MAX_UPLOAD_IMAGE_BYTES,
  '图片字节长度必须在 1 B 至 10 MB 之间'
)
const libraryImportImageFields = {
  title: LibraryItemSchema.shape.title.optional(),
  defaults: LibraryImportDefaultsSchema.optional()
}

export const CreateLibraryFromUrlInputSchema = z.object({
  ...libraryImportImageFields,
  url: z.string().trim().min(1).max(2048),
  description: LibraryItemSchema.shape.description.removeDefault().optional(),
  sourceName: LibraryItemSchema.shape.sourceName.removeDefault().optional(),
  coverBytes: libraryImageBytes.optional(),
  forceCreate: z.boolean().optional()
})
export type CreateLibraryFromUrlInput = z.infer<typeof CreateLibraryFromUrlInputSchema>

export const ImportClipboardImageInputSchema = z.discriminatedUnion('mode', [
  z.object({ ...libraryImportImageFields, mode: z.literal('bytes'), bytes: libraryImageBytes }),
  z.object({ ...libraryImportImageFields, mode: z.literal('native') })
])
export type ImportClipboardImageInput = z.infer<typeof ImportClipboardImageInputSchema>

export const SetLibraryCoverBytesInputSchema = z.discriminatedUnion('mode', [
  z.object({ itemId: z.string().min(1), mode: z.literal('bytes'), bytes: libraryImageBytes }),
  z.object({ itemId: z.string().min(1), mode: z.literal('native') })
])
export type SetLibraryCoverBytesInput = z.infer<typeof SetLibraryCoverBytesInputSchema>

export interface ImportLibraryFilesResult {
  canceled?: boolean
  imported: LibraryItem[]
  deduplicatedIds: string[]
  failed: Array<{ fileName: string; reason: string }>
}

export const PromoteReferenceInputSchema = LibraryImportDefaultsSchema.pick({
  brandName: true, summaryNotes: true, category: true, tags: true
}).extend({
  projectId: z.string().min(1),
  referenceId: z.string().min(1),
  extraClientIds: z.array(z.string()).optional(),
  forceCreate: z.boolean().optional()
})
export type PromoteReferenceInput = z.infer<typeof PromoteReferenceInputSchema>

export const AddLibraryToProjectInputSchema = z.object({
  libraryItemId: z.string().min(1),
  projectId: z.string().min(1),
  linkedZone: z.string().optional(),
  category: ReferenceCategorySchema.optional()
})
export type AddLibraryToProjectInput = z.infer<typeof AddLibraryToProjectInputSchema>

export const ReferenceItemSchema = z.object({
  id: z.string(),
  type: z.enum(['case_study', 'visual_ref', 'ai_concept']).default('case_study'),
  title: z.string(),
  sourceName: z.string(),
  sourceUrl: z.string().default(''),
  imageUrl: z.string().default(''),
  localAssetUrl: z.string().default(''),
  localImagePath: z.string().default(''),
  category: ReferenceCategorySchema,
  highlights: z.array(z.string()),
  tags: z.array(z.string()),
  linkedZone: z.string().default(''),
  isStarred: z.boolean().default(false),
  accentGradient: z.string().optional(),
  libraryItemId: z.string().optional(),
  notes: z.string().max(20000).optional(),
  brandName: z.string().max(120).optional(),
  libraryKind: LibraryItemKindSchema.optional()
})
export type ReferenceItem = z.infer<typeof ReferenceItemSchema>

export const DeckSlideSchema = z.object({
  id: z.string(),
  orderIndex: z.number(),
  slideType: z.string(),
  title: z.string(),
  subtitle: z.string().default(''),
  keyMessage: z.string(),
  bullets: z.array(z.string()),
  layoutHint: z.string(),
  visualNotes: z.string(),
  speakerNotes: z.string(),
  referenceIds: z.array(z.string()).default([])
})
export type DeckSlide = z.infer<typeof DeckSlideSchema>

export const MaterialItemSchema = z.object({
  id: z.string(),
  zoneName: z.string(),
  itemName: z.string(),
  category: z.string(),
  dimensions: z.string(),
  craftSpec: z.string(),
  quantity: z.number(),
  unit: z.string(),
  reusable: z.boolean().default(false),
  leadTimeDays: z.number().default(7),
  estimatedUnitPrice: z.number().default(0),
  notes: z.string().default('')
})
export type MaterialItem = z.infer<typeof MaterialItemSchema>

export const BudgetItemSchema = z.object({
  id: z.string(),
  category: z.string(),
  name: z.string(),
  spec: z.string(),
  quantity: z.number(),
  unit: z.string(),
  unitPriceMin: z.number(),
  unitPriceMax: z.number(),
  priority: z.enum(['must', 'recommended', 'optional']).default('must'),
  notes: z.string().default('')
})
export type BudgetItem = z.infer<typeof BudgetItemSchema>

export const TimelineMilestoneSchema = z.object({
  id: z.string(),
  phase: z.string(),
  title: z.string(),
  daysBeforeEvent: z.number(),
  ownerRole: z.string(),
  deliverable: z.string(),
  riskWarning: z.string().default('')
})
export type TimelineMilestone = z.infer<typeof TimelineMilestoneSchema>

export interface ExecutionBlueprint {
  materials: MaterialItem[]
  budgetItems: BudgetItem[]
  milestones: TimelineMilestone[]
  summaryNotes: string
  generatedFromDirectionId?: string
  updatedAt?: string
}

export interface Project {
  id: string
  slug: string
  clientId: string
  name: string
  eventType: EventType
  stage: ProjectStage
  city: string
  targetDate: string
  budgetMin: number
  budgetMax: number
  venueType: string
  venueAreaSqm: number
  brief: BriefWorkspace
  strategies: StrategyDirection[]
  mindmap: MindmapData
  references: ReferenceItem[]
  deckSlides: DeckSlide[]
  execution: ExecutionBlueprint
  createdAt: string
  updatedAt: string
}

export type ReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max' | 'ultra'

export interface ProviderModelOption {
  id: string
  label: string
  isDefault?: boolean
  defaultEffort?: ReasoningEffort
  efforts?: ReasoningEffort[]
  effortModelIds?: Partial<Record<ReasoningEffort, string>>
}

export interface ProviderDetectionResult {
  kind: AIProviderKind
  label: string
  category: 'local-agent' | 'api' | 'builtin'
  available: boolean
  executablePath?: string
  version?: string
  statusMessage: string
  models?: ProviderModelOption[]
  defaultModel?: string
  defaultEffort?: ReasoningEffort
  modelSource?: 'live' | 'fallback' | 'builtin'
}

export interface ProviderUserConfig {
  kind: AIProviderKind
  enabled: boolean
  customBinaryPath?: string
  extraArgs?: string
  baseUrl?: string
  apiKey?: string
  defaultModel?: string
}

export interface AIRoutingRule {
  capability: AICapability
  primary: AIProviderKind
  fallback: AIProviderKind
  modelOverride?: string
  reasoningEffort?: ReasoningEffort
}

export interface AISettings {
  providers: Record<AIProviderKind, ProviderUserConfig>
  routing: Record<AICapability, AIRoutingRule>
  workspaceRootDir?: string
  theme: 'system' | 'light' | 'dark'
  onboardingCompleted?: boolean
  onboardingCompletedAt?: string
}

export interface AppLaunchContext {
  platform: NodeJS.Platform
  onboardingDevMode: boolean
  launchFlags: string[]
}

export type AgentStreamPayload =
  | { type: 'status'; message: string }
  | { type: 'thinking'; delta: string }
  | { type: 'tool_call'; toolName: string; summary: string }
  | { type: 'tool_result'; toolName: string; summary: string }
  | { type: 'text_delta'; delta: string }
  | { type: 'turn_reset' }
  | { type: 'completed'; summary: string }
  | { type: 'error'; message: string }

export type AgentStreamEvent = AgentStreamPayload & {
  runId: string
  timestamp: string
}

export type AgentToolCategory = 'read' | 'write' | 'workflow' | 'navigation'

export type AgentToolEntityType =
  | 'client'
  | 'project'
  | 'library'
  | 'brief'
  | 'strategy'
  | 'execution'
  | 'workspace'
  | 'export'

export const AgentToolCallRecordSchema = z.object({
  id: z.string(),
  toolName: z.string(),
  label: z.string(),
  category: z.enum(['read', 'write', 'workflow', 'navigation']),
  status: z.enum(['success', 'error']),
  summary: z.string(),
  entityType: z
    .enum(['client', 'project', 'library', 'brief', 'strategy', 'execution', 'workspace', 'export'])
    .optional(),
  entityId: z.string().optional(),
  entityName: z.string().optional()
})
export type AgentToolCallRecord = z.infer<typeof AgentToolCallRecordSchema>

export const AgentNavigationIntentSchema = z.object({
  section: z.enum(['agent', 'projects', 'clients', 'library', 'settings', 'project-workspace']),
  projectId: z.string().optional(),
  stage: z.enum(['brief', 'strategy', 'execution']).optional(),
  strategySubView: z.enum(['directions', 'mindmap', 'moodboard', 'deck', 'outline']).optional(),
  executionSubView: z.enum(['budget', 'materials', 'timeline']).optional(),
  clientId: z.string().optional(),
  libraryAssetId: z.string().optional()
})
export type AgentNavigationIntent = z.infer<typeof AgentNavigationIntentSchema>

export interface AgentToolDescriptor {
  name: string
  category: AgentToolCategory
  description: string
  destructive?: boolean
}

export interface AgentRunRecord {
  id: string
  projectId: string
  capability: AICapability
  providerUsed: AIProviderKind
  title: string
  instruction?: string
  status: 'running' | 'completed' | 'failed' | 'cancelled'
  startedAt: string
  completedAt?: string
  events: AgentStreamEvent[]
  toolCalls?: AgentToolCallRecord[]
  summary?: string
  errorMessage?: string
}

export const AgentArtifactLinkSchema = z.object({
  projectId: z.string(),
  projectName: z.string(),
  stage: z.enum(['brief', 'strategy', 'execution']),
  title: z.string(),
  meta: z.string(),
  ctaLabel: z.string()
})
export type AgentArtifactLink = z.infer<typeof AgentArtifactLinkSchema>

export const AgentChatSuggestedActionSchema = z.object({
  label: z.string(),
  kind: z.enum([
    'run_capability',
    'open_stage',
    'open_clients',
    'open_library',
    'open_projects',
    'open_settings'
  ]),
  capability: z
    .enum([
      'agent_chat',
      'brief_decode',
      'strategy_research',
      'creative_refine',
      'visual_generate',
      'execution_plan'
    ])
    .optional(),
  stage: z.enum(['brief', 'strategy', 'execution']).optional(),
  strategySubView: z.enum(['directions', 'mindmap', 'moodboard', 'deck', 'outline']).optional(),
  executionSubView: z.enum(['budget', 'materials', 'timeline']).optional(),
  projectId: z.string().optional(),
  clientId: z.string().optional(),
  libraryAssetId: z.string().optional()
})
export type AgentChatSuggestedAction = z.infer<typeof AgentChatSuggestedActionSchema>

export const AgentChatMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  createdAt: z.string(),
  attachments: z.array(z.string()).optional(),
  providerUsed: z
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
  toolCalls: z.array(AgentToolCallRecordSchema).optional(),
  artifact: AgentArtifactLinkSchema.optional(),
  suggestedActions: z.array(AgentChatSuggestedActionSchema).optional(),
  isError: z.boolean().optional()
})
export type AgentChatMessage = z.infer<typeof AgentChatMessageSchema>

export const AgentThreadSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  projectId: z.string().nullable(),
  clientId: z.string().nullable(),
  eventType: EventTypeSchema,
  messages: z.array(AgentChatMessageSchema).max(200),
  updatedAt: z.string()
})
export type AgentThread = z.infer<typeof AgentThreadSchema>

export interface WorkspaceStateSnapshot {
  clients: ClientProfile[]
  projects: Project[]
  settings: AISettings
  recentRuns: AgentRunRecord[]
  agentThreads: AgentThread[]
  libraryItems: LibraryItem[]
  dataDir: string
}

export interface CreateProjectInput {
  name: string
  clientId: string
  eventType: EventType
  city: string
  targetDate: string
  budgetMin: number
  budgetMax: number
  venueType: string
  venueAreaSqm: number
  rawBriefText?: string
}

export interface RunAgentTaskInput {
  projectId: string
  capability: AICapability
  instruction?: string
  targetNodeId?: string
  targetSlideId?: string
  directionId?: string
  expandChildren?: boolean
  linkedZone?: string
  providerOverride?: AIProviderKind
  modelOverride?: string
  reasoningEffort?: ReasoningEffort
}

export interface WebReferenceCandidate {
  id: string
  title: string
  imageUrl: string
  thumbnailUrl: string
  sourceName: string
  sourceUrl: string
  tags: string[]
}

export interface ProviderTestResult {
  ok: boolean
  latencyMs: number
  message: string
}

export interface ExportResult {
  success: boolean
  filePath?: string
  canceled?: boolean
  error?: string
}

export interface AgentChatHistoryItem {
  role: 'user' | 'assistant'
  content: string
}

export interface SendAgentChatInput {
  message: string
  projectId?: string
  clientId?: string
  activeStage?: ProjectStage
  activeView?: string
  history?: AgentChatHistoryItem[]
  providerOverride?: AIProviderKind
  modelOverride?: string
  reasoningEffort?: ReasoningEffort
}

export interface AgentWorkspaceSync {
  clients: ClientProfile[]
  projects: Project[]
  libraryItems: LibraryItem[]
  boundProjectId?: string | null
  boundClientId?: string | null
}

export interface SendAgentChatResult {
  runId: string
  reply: string
  providerUsed: AIProviderKind
  toolCalls?: AgentToolCallRecord[]
  artifact?: AgentArtifactLink
  suggestedActions?: AgentChatSuggestedAction[]
  navigation?: AgentNavigationIntent
  workspaceSync?: AgentWorkspaceSync
}

export interface PickedBriefFile {
  name: string
  path: string
  ext: string
}

export const ClientMediaUploadBytesSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('bytes'), bytes: libraryImageBytes }),
  z.object({ mode: z.literal('native') })
])
export type ClientMediaUploadBytesInput = z.infer<typeof ClientMediaUploadBytesSchema>

export interface ClientMediaResult {
  canceled?: boolean
  coverFileName?: string
  localAssetUrl?: string
  localImagePath?: string
}

export interface ClientCaseUrlFetchResult {
  preview: WebClipResult
  coverFileName: string
  localAssetUrl: string
  localImagePath: string
}

export const AnalyzeClientInputSchema = z.object({
  clientId: z.string().min(1),
  instruction: z.string().max(4000).optional(),
  providerOverride: AIProviderKindSchema.optional(),
  modelOverride: z.string().max(120).optional(),
  reasoningEffort: z.enum(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']).optional()
})
export type AnalyzeClientInput = z.infer<typeof AnalyzeClientInputSchema>

export interface AnalyzeClientResult {
  runId: string
  client: ClientProfile
  analysis: ClientBrandAnalysis
  providerUsed: AIProviderKind
}
