import { z } from 'zod'

export type EventType = 'popup' | 'roadshow' | 'booth'
export type ProjectStage = 'brief' | 'strategy' | 'execution'
export type StrategySubView = 'directions' | 'mindmap' | 'moodboard' | 'deck' | 'outline'
export type ExecutionSubView = 'budget' | 'materials' | 'timeline'

export type AICapability =
  | 'brief_decode'
  | 'strategy_research'
  | 'creative_refine'
  | 'visual_generate'
  | 'execution_plan'

export type AIProviderKind =
  | 'local-antigravity'
  | 'local-codex'
  | 'local-claude-code'
  | 'local-kimi-code'
  | 'api-openai-compat'
  | 'api-anthropic'
  | 'api-gemini'
  | 'api-image'
  | 'builtin-demo'

export interface StakeholderProfile {
  id: string
  name: string
  role: string
  aestheticPref: string
  coreConcern: string
}

export interface ClientProfile {
  id: string
  name: string
  industry: string
  brandTone: string[]
  visualKeywords: string[]
  targetAudience: string
  stakeholders: StakeholderProfile[]
  redlines: string[]
  notes: string
  createdAt: string
  updatedAt: string
}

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

export const AlignmentQuestionSchema = z.object({
  id: z.string(),
  category: z.string(),
  question: z.string(),
  rationale: z.string(),
  selectionMode: z.enum(['single', 'multiple']).optional(),
  suggestedOptions: z.array(z.string()),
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

export type ReferenceCategory = 'spatial' | 'facade' | 'interaction' | 'lighting' | 'graphic'

export const ReferenceItemSchema = z.object({
  id: z.string(),
  type: z.enum(['case_study', 'visual_ref', 'ai_concept']).default('case_study'),
  title: z.string(),
  sourceName: z.string(),
  sourceUrl: z.string().default(''),
  imageUrl: z.string().default(''),
  localAssetUrl: z.string().default(''),
  localImagePath: z.string().default(''),
  category: z.enum(['spatial', 'facade', 'interaction', 'lighting', 'graphic']),
  highlights: z.array(z.string()),
  tags: z.array(z.string()),
  linkedZone: z.string().default(''),
  isStarred: z.boolean().default(false),
  accentGradient: z.string().optional()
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

export interface ProviderDetectionResult {
  kind: AIProviderKind
  label: string
  category: 'local-agent' | 'api' | 'builtin'
  available: boolean
  executablePath?: string
  version?: string
  statusMessage: string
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
}

export interface AISettings {
  providers: Record<AIProviderKind, ProviderUserConfig>
  routing: Record<AICapability, AIRoutingRule>
  workspaceRootDir?: string
  theme: 'system' | 'light' | 'dark'
}

export type AgentStreamPayload =
  | { type: 'status'; message: string }
  | { type: 'thinking'; delta: string }
  | { type: 'tool_call'; toolName: string; summary: string }
  | { type: 'tool_result'; toolName: string; summary: string }
  | { type: 'text_delta'; delta: string }
  | { type: 'completed'; summary: string }
  | { type: 'error'; message: string }

export type AgentStreamEvent = AgentStreamPayload & {
  runId: string
  timestamp: string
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
  summary?: string
  errorMessage?: string
}

export interface WorkspaceStateSnapshot {
  clients: ClientProfile[]
  projects: Project[]
  settings: AISettings
  recentRuns: AgentRunRecord[]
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
