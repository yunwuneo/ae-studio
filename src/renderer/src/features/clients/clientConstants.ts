import type {
  ClientCaseEventType,
  ClientCaseOwnership,
  ClientCooperationStatus,
  ClientPastCase,
  ClientProfile,
  ClientReferenceLinkCategory,
  Project,
  StakeholderDecisionPower
} from '@shared/types'

export const CLIENT_DIVIDER = 'border-black/[0.07] dark:border-white/[0.08]'

export const CLIENT_INPUT =
  'rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50/80 dark:bg-[#141518] px-3 py-1.5 text-[12.5px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-[#225d4e] dark:focus:border-emerald-500/70 transition-colors'

export const CLIENT_INPUT_QUIET =
  'rounded-lg border border-transparent bg-transparent px-2.5 py-1.5 text-[12.5px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none hover:border-black/[0.08] dark:hover:border-white/[0.1] hover:bg-black/[0.02] dark:hover:bg-white/[0.03] focus:border-[#225d4e] dark:focus:border-emerald-500/70 focus:bg-white dark:focus:bg-[#17181B] transition-colors'

export const CLIENT_TEXTAREA =
  'rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50/80 dark:bg-[#141518] px-3 py-2 text-[12.5px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-[#225d4e] dark:focus:border-emerald-500/70 leading-relaxed transition-colors'

export const CLIENT_TEXTAREA_QUIET =
  'rounded-lg border border-transparent bg-transparent px-2.5 py-1.5 text-[12.5px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none hover:border-black/[0.08] dark:hover:border-white/[0.1] hover:bg-black/[0.02] dark:hover:bg-white/[0.03] focus:border-[#225d4e] dark:focus:border-emerald-500/70 focus:bg-white dark:focus:bg-[#17181B] leading-relaxed transition-colors'

export const CLIENT_BTN_SECONDARY =
  'ae-press ae-btn-secondary inline-flex items-center gap-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#1A1C21] hover:bg-black/[0.03] dark:hover:bg-white/[0.06] px-2.5 py-1.5 text-[12px] text-zinc-700 dark:text-zinc-200 disabled:opacity-40'

export const CLIENT_BTN_GHOST =
  'ae-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] disabled:opacity-40'

export const CLIENT_BTN_PRIMARY =
  'ae-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium disabled:opacity-40 disabled:pointer-events-none'

export const COOPERATION_STATUS_META: Record<
  ClientCooperationStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  active: {
    label: '合作中',
    dotClass: 'bg-[#225d4e] dark:bg-emerald-400',
    badgeClass:
      'border-[#225d4e]/25 bg-[#225d4e]/[0.08] text-[#225d4e] dark:border-emerald-400/25 dark:bg-emerald-500/12 dark:text-emerald-300'
  },
  pitching: {
    label: '比稿推进',
    dotClass: 'bg-amber-500',
    badgeClass:
      'border-amber-500/25 bg-amber-500/[0.08] text-amber-800 dark:border-amber-400/25 dark:bg-amber-500/12 dark:text-amber-300'
  },
  prospect: {
    label: '潜在储备',
    dotClass: 'bg-zinc-400 dark:bg-zinc-500',
    badgeClass:
      'border-black/[0.09] bg-black/[0.03] text-zinc-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300'
  },
  paused: {
    label: '暂缓',
    dotClass: 'bg-zinc-400 dark:bg-zinc-500',
    badgeClass:
      'border-black/[0.07] bg-transparent text-zinc-500 dark:border-white/[0.08] dark:text-zinc-400'
  }
}

export const DECISION_POWER_META: Record<
  StakeholderDecisionPower,
  { label: string; badgeClass: string }
> = {
  final: {
    label: '最终拍板',
    badgeClass:
      'border-[#225d4e]/30 bg-[#225d4e]/[0.09] text-[#225d4e] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300'
  },
  key_influencer: {
    label: '核心推动',
    badgeClass:
      'border-amber-500/30 bg-amber-500/[0.08] text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-300'
  },
  executor: {
    label: '日常对接',
    badgeClass:
      'border-black/[0.09] bg-black/[0.03] text-zinc-600 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-zinc-300'
  },
  procurement: {
    label: '采购 / 法务',
    badgeClass:
      'border-black/[0.09] bg-black/[0.03] text-zinc-500 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-400'
  }
}

export const CASE_OWNERSHIP_META: Record<
  ClientCaseOwnership,
  { label: string; shortLabel: string; badgeClass: string; desc: string }
> = {
  ours: {
    label: '我们做的',
    shortLabel: '我方',
    badgeClass:
      'border-[#225d4e]/30 bg-[#225d4e]/[0.09] text-[#225d4e] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    desc: '我方团队过往承接交付的案例，沉淀执行经验与口碑'
  },
  external: {
    label: '别家做的',
    shortLabel: '别家',
    badgeClass:
      'border-amber-500/30 bg-amber-500/[0.08] text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-300',
    desc: '其他代理公司 / 友商为该品牌做的案例，用于分析审美演变与规避雷同'
  },
  inhouse: {
    label: '品牌自办',
    shortLabel: '自办',
    badgeClass:
      'border-black/[0.1] bg-black/[0.035] text-zinc-600 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-zinc-300',
    desc: '品牌内部团队自主举办的沙龙、联名或常规陈列活动'
  }
}

export const CASE_EVENT_TYPE_LABELS: Record<ClientCaseEventType, string> = {
  popup: '快闪 Pop-up',
  roadshow: '路演巡展',
  booth: '小型展会',
  other: '其他线下'
}

export const REF_LINK_CATEGORY_LABELS: Record<ClientReferenceLinkCategory, string> = {
  vi: 'VI / 品牌手册',
  brief: '历史 Brief',
  website: '官网 / 官媒',
  social: '社媒参考',
  report: '行业报告',
  competitor: '竞品情报',
  other: '其他资料'
}

export const BRAND_TIER_PRESETS = [
  '高端奢华',
  '轻奢设计师品牌',
  '质感新消费',
  '大众潮流',
  '科技智能硬件',
  'B2B / 专业品牌'
]

export function createEmptyClient(seed?: Partial<ClientProfile>): ClientProfile {
  const now = new Date().toISOString()
  return {
    id: `client-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: seed?.name?.trim() || '新品牌客户',
    englishName: seed?.englishName?.trim() || '',
    industry: seed?.industry?.trim() || '生活方式 / 消费品',
    brandTier: seed?.brandTier?.trim() || '',
    cooperationStatus: seed?.cooperationStatus || 'active',
    positioning: seed?.positioning || '',
    coreProducts: seed?.coreProducts || [],
    brandTone: seed?.brandTone || [],
    visualKeywords: seed?.visualKeywords || [],
    brandColors: seed?.brandColors || [],
    targetAudience: seed?.targetAudience || '',
    preferredEventTypes: seed?.preferredEventTypes || ['popup'],
    typicalBudgetRange: seed?.typicalBudgetRange || '',
    preferredCities: seed?.preferredCities || [],
    preferredVenues: seed?.preferredVenues || [],
    channels: seed?.channels || [],
    competitors: seed?.competitors || [],
    referenceLinks: seed?.referenceLinks || [],
    stakeholders: seed?.stakeholders || [],
    redlines: seed?.redlines || [],
    approvalFlow: seed?.approvalFlow || '',
    notes: seed?.notes || '',
    pastCases: seed?.pastCases || [],
    brandAnalysis: null,
    createdAt: now,
    updatedAt: now
  }
}

export function createEmptyPastCase(
  ownership: ClientCaseOwnership = 'external'
): ClientPastCase {
  const now = new Date().toISOString()
  return {
    id: `case-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownership,
    agencyName: ownership === 'ours' ? '我方团队' : ownership === 'inhouse' ? '品牌市场部' : '',
    title: '',
    eventType: 'popup',
    date: new Date().toISOString().slice(0, 7),
    city: '',
    venue: '',
    areaSqm: undefined,
    budgetRange: '',
    themeAndConcept: '',
    highlights: [],
    weaknesses: [],
    outcomeMetrics: '',
    clientFeedback: '',
    takeawaysForUs: '',
    sourceUrl: '',
    imageUrl: '',
    coverFileName: '',
    localAssetUrl: '',
    localImagePath: '',
    linkedProjectId: undefined,
    linkedLibraryItemIds: [],
    tags: [],
    rating: undefined,
    createdAt: now,
    updatedAt: now
  }
}

export function buildPastCaseFromProject(project: Project): ClientPastCase {
  const now = new Date().toISOString()
  const primary = project.strategies.find((s) => s.isPrimary) || project.strategies[0]
  const minW = (project.budgetMin / 10000).toFixed(0)
  const maxW = (project.budgetMax / 10000).toFixed(0)
  const estMin = project.execution.budgetItems.reduce((s, i) => s + i.quantity * i.unitPriceMin, 0)
  const estMax = project.execution.budgetItems.reduce((s, i) => s + i.quantity * i.unitPriceMax, 0)
  const budgetRange =
    estMax > 0
      ? `${(estMin / 10000).toFixed(1)}–${(estMax / 10000).toFixed(1)} 万（估算）`
      : `${minW}–${maxW} 万`

  const themeParts = [
    primary ? `${primary.title}${primary.slogan ? ` · ${primary.slogan}` : ''}` : '',
    primary?.bigIdea || project.brief.decoded?.summary || ''
  ].filter(Boolean)

  return {
    id: `case-proj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownership: 'ours',
    agencyName: '我方团队',
    title: project.name,
    eventType: project.eventType,
    date: project.targetDate ? project.targetDate.slice(0, 7) : now.slice(0, 7),
    city: project.city,
    venue: project.venueType,
    areaSqm: project.venueAreaSqm || undefined,
    budgetRange,
    themeAndConcept: themeParts.join('\n'),
    highlights: primary
      ? [...primary.viralHooks.slice(0, 2), ...primary.interactionMechanics.slice(0, 1)]
      : [],
    weaknesses: primary ? primary.feasibilityNotes.slice(0, 2) : [],
    outcomeMetrics: project.brief.decoded?.kpis.join('；') || '',
    clientFeedback: '',
    takeawaysForUs: project.brief.privateNotes || '',
    sourceUrl: '',
    imageUrl: '',
    coverFileName: '',
    localAssetUrl: '',
    localImagePath: '',
    linkedProjectId: project.id,
    linkedLibraryItemIds: project.references
      .map((r) => r.libraryItemId)
      .filter((id): id is string => Boolean(id)),
    tags: primary ? primary.toneKeywords.slice(0, 4) : [],
    rating: 4,
    createdAt: now,
    updatedAt: now
  }
}

export function formatShortTime(iso?: string): string {
  if (!iso) return ''
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  const now = new Date()
  const sameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate()
  const hm = dt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  if (sameDay) return hm
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${hm}`
}

export function deriveClientRelationshipLabel(
  client: ClientProfile,
  clientProjects: Project[]
): string {
  const oursDates = client.pastCases
    .filter((c) => c.ownership === 'ours' && Boolean(c.date?.trim()))
    .map((c) => c.date.trim().slice(0, 7))
    .sort()
  const latestCaseMonth = oursDates[oursDates.length - 1]

  const projectTimestamps = clientProjects
    .map((p) => ({ ms: new Date(p.updatedAt).getTime(), iso: p.updatedAt }))
    .filter((x) => Number.isFinite(x.ms))
    .sort((a, b) => b.ms - a.ms)
  const latestProject = projectTimestamps[0]

  const nowMs = Date.now()
  if (latestProject && nowMs - latestProject.ms <= 30 * 86400000) {
    return '近期推进'
  }

  if (latestCaseMonth) {
    return `上次合作 ${latestCaseMonth}`
  }

  if (latestProject) {
    return `上次合作 ${latestProject.iso.slice(0, 7)}`
  }

  const updatedMs = new Date(client.updatedAt).getTime()
  if (Number.isFinite(updatedMs)) {
    const days = Math.max(0, Math.floor((nowMs - updatedMs) / 86400000))
    return days === 0 ? '档案更新于今日' : `档案更新 ${days} 天前`
  }

  return '档案已建立'
}
