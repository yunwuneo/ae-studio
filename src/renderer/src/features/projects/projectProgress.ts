import type { Project, ProjectStage } from '@shared/types'
import type { TickMeterStep } from '../../components/ui/TickMeter'

export const PROJECT_STAGE_META = {
  brief: { index: '01', label: 'Brief 对齐', key: '1' },
  strategy: { index: '02', label: '策略工坊', key: '2' },
  execution: { index: '03', label: '落地执行', key: '3' }
} as const

export type StageState = 'todo' | 'current' | 'partial' | 'done'

export interface StageProgress {
  stage: ProjectStage
  state: StageState
  /** 0..1 completion fraction derived strictly from real Project fields. */
  fraction: number
  tone: 'accent' | 'warn' | 'danger'
  statusText: string
  summary: string
}

export interface ProjectProgress {
  stages: [StageProgress, StageProgress, StageProgress]
  doneCount: number
  /** First unfinished stage, or null when all three stages are complete. */
  currentStage: ProjectStage | null
  /** Index of currentStage inside [brief, strategy, execution], or undefined when all done. */
  activeIndex: number | undefined
  headline: string
  headlineTone: 'neutral' | 'warn' | 'danger'
  cta: { label: string; stage: ProjectStage }
  tickSteps: TickMeterStep[]
}

export interface EstimatedBudgetTotals {
  minYuan: number
  maxYuan: number
  hasBudgetItems: boolean
  hasBudgetCap: boolean
  isOverBudget: boolean
  overYuan: number
  marginYuan: number
}

const STAGE_ORDER: readonly ProjectStage[] = ['brief', 'strategy', 'execution']

function formatWanNumber(yuan: number): string {
  const safe = Number.isFinite(yuan) ? yuan : 0
  const wan = Math.round((safe / 10000) * 10) / 10
  return Number.isInteger(wan) ? String(wan) : wan.toFixed(1)
}

/** Formats a single yuan amount into wan units, e.g. "¥1.9 万" or "¥35 万". Falls back to yuan below 1万 (excluding 0). */
export function formatWanAmount(yuan: number): string {
  const safe = Number.isFinite(yuan) ? yuan : 0
  if (Math.abs(safe) > 0 && Math.abs(safe) < 10000) {
    return `${safe < 0 ? '-' : ''}¥${Math.round(Math.abs(safe)).toLocaleString('zh-CN')}`
  }
  return `¥${formatWanNumber(safe)} 万`
}

/** Formats a yuan min/max interval into wan units, e.g. "¥20–35 万". */
export function formatWanRange(minYuan: number, maxYuan: number): string {
  const a = Number.isFinite(minYuan) ? minYuan : 0
  const b = Number.isFinite(maxYuan) ? maxYuan : 0
  const lo = Math.min(a, b)
  const hi = Math.max(a, b)
  if (hi < 10000) {
    const loRounded = Math.round(lo)
    const hiRounded = Math.round(hi)
    if (loRounded === hiRounded) {
      return `${loRounded < 0 ? '-' : ''}¥${Math.abs(loRounded).toLocaleString('zh-CN')}`
    }
    const loPrefix = loRounded < 0 ? '-¥' : '¥'
    const hiPrefix = hiRounded < 0 ? '-¥' : loRounded < 0 ? '¥' : ''
    return `${loPrefix}${Math.abs(loRounded).toLocaleString('zh-CN')}–${hiPrefix}${Math.abs(hiRounded).toLocaleString('zh-CN')}`
  }
  const loText = formatWanNumber(lo)
  const hiText = formatWanNumber(hi)
  if (loText === hiText) return `¥${loText} 万`
  return `¥${loText}–${hiText} 万`
}

/**
 * Computes signed days remaining until a local `YYYY-MM-DD` date string.
 * Performs strict round-trip calendar validation so invalid dates like `2026-02-31` return null.
 */
export function getDaysLeft(targetDate: string, now = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetDate.trim())
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null
  }

  const parsed = new Date(year, month - 1, day)
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((parsed.getTime() - today.getTime()) / 86_400_000)
}

/** Aggregates estimated execution budget totals and checks against the project's target cap. */
export function getEstimatedBudgetTotals(p: Project): EstimatedBudgetTotals {
  const items = p.execution.budgetItems
  const hasBudgetItems = items.length > 0

  let minYuan = 0
  let maxYuan = 0
  for (const item of items) {
    const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0
    const a = Math.max(0, Number.isFinite(item.unitPriceMin) ? item.unitPriceMin : 0)
    const b = Math.max(0, Number.isFinite(item.unitPriceMax) ? item.unitPriceMax : 0)
    minYuan += qty * Math.min(a, b)
    maxYuan += qty * Math.max(a, b)
  }

  const cap = Number.isFinite(p.budgetMax) ? p.budgetMax : 0
  const hasBudgetCap = cap > 0
  const isOverBudget = hasBudgetItems && hasBudgetCap && maxYuan > cap
  const overYuan = isOverBudget ? maxYuan - cap : 0
  const marginYuan = hasBudgetItems && hasBudgetCap && !isOverBudget ? cap - maxYuan : 0

  return {
    minYuan,
    maxYuan,
    hasBudgetItems,
    hasBudgetCap,
    isOverBudget,
    overYuan,
    marginYuan
  }
}

/**
 * Single source of truth for project stage progress, headline summary, primary CTA,
 * and TickMeter step descriptors across Sidebar, Overview, AgentLanding, ClientBrandTab, and ProjectHomeView.
 */
export function getProjectProgress(p: Project, _now = new Date()): ProjectProgress {
  const rawLen = p.brief.rawText.trim().length
  const attachCount = p.brief.attachments.length
  const hasRaw = rawLen > 0 || attachCount > 0
  const decoded = p.brief.decoded
  const questions = p.brief.alignmentQuestions
  const totalQ = questions.length
  const answeredQ = questions.filter((q) => q.status === 'answered').length
  const askClientQ = questions.filter((q) => q.status === 'ask_client').length
  const pendingQ = questions.filter((q) => q.status === 'pending').length

  const briefDone = Boolean(decoded && p.brief.isAligned)
  const briefFraction = briefDone
    ? 1
    : !decoded
      ? hasRaw
        ? 0.15
        : 0
      : totalQ > 0
        ? 0.4 + 0.55 * ((answeredQ + askClientQ) / totalQ)
        : 0.4
  const briefTone: StageProgress['tone'] = askClientQ > 0 ? 'warn' : 'accent'

  const strategies = p.strategies
  const primary = strategies.find((s) => s.isPrimary) ?? null
  const strategyDone = strategies.length > 0
  const strategyFraction = strategyDone ? 1 : 0
  const strategyTone: StageProgress['tone'] = 'accent'

  const budgetTotals = getEstimatedBudgetTotals(p)
  const hasBudgetItems = budgetTotals.hasBudgetItems
  const hasPartialExecution =
    !hasBudgetItems && (p.execution.materials.length > 0 || p.execution.milestones.length > 0)
  const executionDone = hasBudgetItems
  const executionFraction = executionDone ? 1 : hasPartialExecution ? 0.5 : 0
  const executionTone: StageProgress['tone'] = budgetTotals.isOverBudget ? 'danger' : 'accent'

  const doneMap: Record<ProjectStage, boolean> = {
    brief: briefDone,
    strategy: strategyDone,
    execution: executionDone
  }

  const activeIdx = STAGE_ORDER.findIndex((stage) => !doneMap[stage])
  const currentStage: ProjectStage | null = activeIdx === -1 ? null : STAGE_ORDER[activeIdx]
  const activeIndex: number | undefined = activeIdx === -1 ? undefined : activeIdx
  const allDone = currentStage === null

  const resolveState = (stage: ProjectStage, done: boolean, fraction: number): StageState => {
    if (done) return 'done'
    if (currentStage === stage) return 'current'
    if (fraction > 0) return 'partial'
    return 'todo'
  }

  const rawImportParts = [
    rawLen > 0 ? `${rawLen} 字` : '',
    attachCount > 0 ? `${attachCount} 个附件` : ''
  ].filter(Boolean)
  const rawImportText = rawImportParts.join(' / ')

  const briefStatusText = briefDone
    ? askClientQ > 0
      ? `已对齐 · 待问客户 ${askClientQ}`
      : '已对齐'
    : decoded && askClientQ > 0
      ? `待问客户 ${askClientQ}`
      : decoded && totalQ > 0
        ? `对齐中 ${answeredQ + askClientQ}/${totalQ}`
        : decoded
          ? '对齐中'
          : hasRaw
            ? '待拆解'
            : '未开始'

  const briefSummary = decoded
    ? decoded.summary.trim() || 'Brief 已拆解'
    : hasRaw
      ? `已导入 ${rawImportText}，待拆解`
      : '粘贴 Brief 或拖入 PDF / Word / PPT'

  const strategyStatusText = strategyDone
    ? primary
      ? '已定主推'
      : `${strategies.length} 套方向`
    : currentStage === 'strategy'
      ? '进行中'
      : '未开始'

  const strategySummary = !strategyDone
    ? '尚未生成策略方向'
    : primary
      ? `${strategies.length} 套方向 · 主推「${primary.title}」· 预算适配 ${primary.budgetFitScore}`
      : `${strategies.length} 套方向 · 尚未选定主推`

  const executionStatusText = executionDone
    ? budgetTotals.isOverBudget
      ? `超支 ${formatWanAmount(budgetTotals.overYuan)}`
      : '已拆解'
    : hasPartialExecution
      ? '待补报价'
      : currentStage === 'execution'
        ? '进行中'
        : '未开始'

  const executionSummary = hasBudgetItems
    ? `估算 ${formatWanRange(budgetTotals.minYuan, budgetTotals.maxYuan)} · 物料 ${p.execution.materials.length} 项 · 倒排 ${p.execution.milestones.length} 个节点`
    : hasPartialExecution
      ? `已整理物料 ${p.execution.materials.length} 项 · 倒排 ${p.execution.milestones.length} 个节点，待补充报价`
      : '尚未拆解'

  const stages: [StageProgress, StageProgress, StageProgress] = [
    {
      stage: 'brief',
      state: resolveState('brief', briefDone, briefFraction),
      fraction: briefFraction,
      tone: briefTone,
      statusText: briefStatusText,
      summary: briefSummary
    },
    {
      stage: 'strategy',
      state: resolveState('strategy', strategyDone, strategyFraction),
      fraction: strategyFraction,
      tone: strategyTone,
      statusText: strategyStatusText,
      summary: strategySummary
    },
    {
      stage: 'execution',
      state: resolveState('execution', executionDone, executionFraction),
      fraction: executionFraction,
      tone: executionTone,
      statusText: executionStatusText,
      summary: executionSummary
    }
  ]

  const doneCount = stages.filter((s) => s.state === 'done').length

  let cta: ProjectProgress['cta']
  if (!hasRaw && !decoded) {
    cta = { label: '导入并拆解 Brief', stage: 'brief' }
  } else if (hasRaw && !decoded) {
    cta = { label: '拆解 Brief', stage: 'brief' }
  } else if (decoded && !p.brief.isAligned) {
    cta = { label: '继续对齐 Brief', stage: 'brief' }
  } else if (!strategyDone) {
    cta = { label: '生成策略方案', stage: 'strategy' }
  } else if (!hasBudgetItems) {
    cta = { label: '拆解报价与物料', stage: 'execution' }
  } else {
    cta = { label: '查看落地执行', stage: 'execution' }
  }

  let headline: string
  let headlineTone: ProjectProgress['headlineTone'] = 'neutral'
  if (!hasRaw && !decoded) {
    headline = '还没有 Brief，从导入客户需求开始。'
  } else if (hasRaw && !decoded) {
    headline = `Brief 已导入（${rawImportText}），尚未拆解。`
  } else if (decoded && !p.brief.isAligned) {
    headline = `Brief 已拆解，${pendingQ} 题待回答${askClientQ > 0 ? `，${askClientQ} 题待问客户` : ''}。`
    if (askClientQ > 0) headlineTone = 'warn'
  } else if (!strategyDone) {
    headline = 'Brief 已对齐，可以生成策略方向。'
  } else if (!primary) {
    headline = `已生成 ${strategies.length} 套策略方向，尚未选定主推。`
  } else if (!hasBudgetItems) {
    headline = `主推「${primary.title}」，待拆解报价与物料。`
  } else if (budgetTotals.isOverBudget) {
    headline = `估算超出目标上限 ${formatWanAmount(budgetTotals.overYuan)}。`
    headlineTone = 'danger'
  } else if (budgetTotals.hasBudgetCap) {
    headline = `估算 ${formatWanRange(budgetTotals.minYuan, budgetTotals.maxYuan)}，距目标上限余量 ${formatWanAmount(budgetTotals.marginYuan)}。`
  } else {
    headline = `估算 ${formatWanRange(budgetTotals.minYuan, budgetTotals.maxYuan)}，三步均已就绪。`
  }

  const tickSteps: TickMeterStep[] = stages.map((s) => ({
    label: PROJECT_STAGE_META[s.stage].label,
    done: s.state === 'done',
    tone: s.tone
  }))

  return {
    stages,
    doneCount,
    currentStage,
    activeIndex,
    headline,
    headlineTone,
    cta,
    tickSteps
  }
}
