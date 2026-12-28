import { EVENT_DOMAIN_PRESETS } from './presets'
import type {
  AlignmentQuestion,
  AlignmentTargetField,
  EventType,
  Project,
  ProjectParameterPatch
} from './types'

const MAJOR_CITIES = [
  '上海',
  '北京',
  '深圳',
  '广州',
  '杭州',
  '成都',
  '南京',
  '苏州',
  '武汉',
  '重庆',
  '西安',
  '厦门',
  '长沙',
  '青岛',
  '天津',
  '宁波',
  '郑州',
  '合肥',
  '沈阳',
  '大连',
  '昆明',
  '福州',
  '无锡',
  '佛山',
  '东莞',
  '济南',
  '哈尔滨',
  '珠海',
  '三亚',
  '海口',
  '长春',
  '太原',
  '南昌',
  '南宁',
  '贵阳',
  '石家庄',
  '常州',
  '温州',
  '香港',
  '澳门',
  '台北'
]

const CITY_RE = new RegExp(`(${MAJOR_CITIES.join('|')})`)
const USE_BRIEF_CUE = /(?:以|按|遵循|采用).{0,6}(?:原始\s*)?(?:brief|需求书|需求文档|文档|原稿|文案)/i
const KEEP_PROJECT_CUE = /(?:以|按|保持|沿用).{0,6}(?:当前|现有|原|系统|项目)(?:设置|设定|参数|预算|配置)/
const ASK_CLIENT_CUE = /待.*确认|向客户确认|问客户|待客户/

function formatWanValue(yuan: number): string {
  if (yuan >= 10000) {
    const wan = yuan / 10000
    return Number.isInteger(wan) ? `${wan}万` : `${Number(wan.toFixed(1))}万`
  }
  return yuan.toLocaleString('zh-CN')
}

export function formatBudgetDisplay(budgetMin: number, budgetMax: number): string {
  const min = Math.max(0, Math.round(budgetMin))
  const max = Math.max(0, Math.round(budgetMax))
  if (min === max) {
    return `¥${formatWanValue(max)}`
  }
  if (min >= 10000 && max >= 10000) {
    const minW = Number((min / 10000).toFixed(1))
    const maxW = Number((max / 10000).toFixed(1))
    const minStr = Number.isInteger(minW) ? String(minW) : String(minW)
    const maxStr = Number.isInteger(maxW) ? String(maxW) : String(maxW)
    return `¥${minStr}–${maxStr}万`
  }
  return `¥${min.toLocaleString('zh-CN')}–${max.toLocaleString('zh-CN')}`
}

function parseNumericToken(raw: string): number {
  return Number(raw.replace(/,/g, ''))
}

export function parseBudgetFromText(
  text: string,
  opts?: { currentMin?: number; currentMax?: number; requireExplicitLabel?: boolean }
): { budgetMin: number; budgetMax: number } | null {
  const cleaned = text.trim()
  if (!cleaned) return null

  const labelRe = /(总预算|项目预算|实际预算|整体预算|预算|总价|制作费|费用上限|预算上限|预算下限|费用|金额|经费)/
  if (opts?.requireExplicitLabel && !labelRe.test(cleaned)) {
    return null
  }

  // If the text contrasts an old value with a corrected target (e.g. "将 20-35万 调整为 50万"),
  // parse the target clause first so we never accidentally grab the old figure.
  const correctedClause = cleaned.match(
    /(?:改为|调整为|变更为|修正为|确认为|实为|实际为|实际预算为|最终为|应为)\s*(?:¥|￥)?([^，,。；;（(]{1,28})/
  )
  if (correctedClause?.[1]) {
    const fromTarget = parseBudgetFromText(correctedClause[1], {
      currentMin: opts?.currentMin,
      currentMax: opts?.currentMax,
      requireExplicitLabel: false
    })
    if (fromTarget) return fromTarget
  }

  // 1. Wan range: "30-50万", "30~50万元", "30至50w", "30万-50万"
  const wanRange = cleaned.match(
    /(\d+(?:\.\d+)?)\s*(?:万元|万|w|W)?\s*[-~～至到—–]\s*(\d+(?:\.\d+)?)\s*(?:万元|万|w|W)(?![a-zA-Z])/
  )
  if (wanRange) {
    const a = Math.round(Number(wanRange[1]) * 10000)
    const b = Math.round(Number(wanRange[2]) * 10000)
    if (a > 0 && b > 0) {
      return { budgetMin: Math.min(a, b), budgetMax: Math.max(a, b) }
    }
  }

  // 2. Yuan range: "200,000-350,000元", "¥200000~350000"
  const yuanRange = cleaned.match(
    /(?:¥|￥|RMB)?\s*(\d{1,3}(?:,\d{3})+|\d{4,8})\s*元?\s*[-~～至到—–]\s*(?:¥|￥|RMB)?\s*(\d{1,3}(?:,\d{3})+|\d{4,8})\s*元?/
  )
  if (yuanRange) {
    const a = parseNumericToken(yuanRange[1])
    const b = parseNumericToken(yuanRange[2])
    if (a >= 1000 && b >= 1000) {
      return { budgetMin: Math.min(a, b), budgetMax: Math.max(a, b) }
    }
  }

  // 3. Upper-bound single Wan: "上限50万", "不超过50万", "控制在50万以内", "50万以内"
  const upperWan =
    cleaned.match(
      /(?:上限|不超过|封顶|控制在|最多|最高|红线)\s*(?:为|是|在|到|约|大约|¥|￥)?\s*(\d+(?:\.\d+)?)\s*(?:万元|万|w|W)(?![a-zA-Z])/
    ) ||
    cleaned.match(/(\d+(?:\.\d+)?)\s*(?:万元|万|w|W)\s*(?:以内|以下|封顶|上限)/)
  if (upperWan) {
    const val = Math.round(Number(upperWan[1]) * 10000)
    if (val > 0) {
      const prevMin = opts?.currentMin ?? 0
      const nextMin =
        prevMin > 0 && prevMin < val && prevMin >= val * 0.5 ? prevMin : Math.round(val * 0.8)
      return { budgetMin: nextMin, budgetMax: val }
    }
  }

  // 4. Lower-bound single Wan: "下限30万", "不少于30万", "至少30万"
  const lowerWan = cleaned.match(
    /(?:下限|不少于|至少|保底|最低)\s*(?:为|是|在|¥|￥)?\s*(\d+(?:\.\d+)?)\s*(?:万元|万|w|W)(?![a-zA-Z])/
  )
  if (lowerWan) {
    const val = Math.round(Number(lowerWan[1]) * 10000)
    if (val > 0) {
      const prevMax = opts?.currentMax ?? 0
      const nextMax = prevMax > val ? prevMax : Math.round(val * 1.25)
      return { budgetMin: val, budgetMax: nextMax }
    }
  }

  // 5. Single Wan value: "50万", "¥50万元", "50W"
  const singleWan = cleaned.match(/(?:¥|￥|RMB)?\s*(\d+(?:\.\d+)?)\s*(?:万元|万|w|W)(?![a-zA-Z])/)
  if (singleWan) {
    const val = Math.round(Number(singleWan[1]) * 10000)
    if (val > 0) {
      return { budgetMin: val, budgetMax: val }
    }
  }

  // 6. Explicit Yuan amount: "500,000元", "¥500000", "预算 500000"
  const singleYuan =
    cleaned.match(/(?:¥|￥|RMB)\s*(\d{1,3}(?:,\d{3})+|\d{4,8})\s*元?/) ||
    cleaned.match(/(\d{1,3}(?:,\d{3})+|\d{4,8})\s*元/) ||
    cleaned.match(/(?:预算|总价|费用|金额|经费)\s*(?:为|是|改为|调到|调整为|确认为|约|[：:])\s*(\d{4,8})(?!\s*[㎡平人篇天个项])/)
  if (singleYuan) {
    const val = parseNumericToken(singleYuan[1])
    if (val >= 1000) {
      return { budgetMin: val, budgetMax: val }
    }
  }

  return null
}

export function parseAreaFromText(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:㎡|m²|m2|平米|平方米|平方|平(?![均台面整]))/i)
  if (!m) return null
  const val = Math.round(Number(m[1]))
  if (val >= 5 && val <= 50000) return val
  return null
}

export function parseDateFromText(text: string, fallbackYear?: number): string | null {
  // Full date: 2027-06-15, 2027/6/15, 2027.06.15, 2027年6月15日
  const full = text.match(/(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?/)
  if (full) {
    const y = Number(full[1])
    const m = Number(full[2])
    const d = Number(full[3])
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
  }

  // Year + month + 上/中/下旬: 2027年6月中旬
  const xun = text.match(/(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(上旬|中旬|下旬|初|底)/)
  if (xun) {
    const y = Number(xun[1])
    const m = Number(xun[2])
    const day = xun[3] === '上旬' || xun[3] === '初' ? 5 : xun[3] === '中旬' ? 15 : 25
    if (m >= 1 && m <= 12) {
      return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  // Month + day without year: 6月15日 (only when a date cue exists or unambiguous)
  const md = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/)
  if (md) {
    const m = Number(md[1])
    const d = Number(md[2])
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const year = fallbackYear || new Date().getFullYear()
      return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
  }

  return null
}

export function parseCityFromText(text: string): string | null {
  const m = text.match(CITY_RE)
  if (!m) return null
  return m[1]
}

export function parseEventTypeFromText(text: string): EventType | null {
  if (/路演|巡展|多城|roadshow/i.test(text)) return 'roadshow'
  if (/展会|展位|特装|报馆|参展|booth/i.test(text)) return 'booth'
  if (/快闪|pop-?up/i.test(text)) return 'popup'
  return null
}

export function parseVenueTypeFromText(text: string): string | null {
  const patterns: Array<[RegExp, string]> = [
    [/展馆特装|特装展位|标准展位|会展中心|博览中心/, '展馆特装展位'],
    [/户外广场|室外广场|外广场|露天广场|户外点位/, '户外广场'],
    [/商圈.*中庭|商场.*中庭|室内中庭|购物中心中庭/, '商圈室内中庭'],
    [/艺术中心|美术馆|画廊空间/, '艺术中心 / 画廊空间'],
    [/临街独栋|街区独栋|品牌独立空间|沿街商铺/, '临街独栋空间']
  ]
  for (const [re, label] of patterns) {
    if (re.test(text)) return label
  }
  const explicit = text.match(/(?:场地类型|场地性质|场地为|改在|位于)[：:为是]?\s*([^，,。；;\n]{2,24})/)
  return explicit?.[1]?.trim() || null
}

/**
 * Extracts explicit project parameters stated in raw Brief text (used for discrepancy detection
 * and for resolving options like "以原始 Brief 为准").
 */
export function extractProjectParametersFromText(
  rawText: string,
  opts?: { currentMin?: number; currentMax?: number; fallbackYear?: number }
): ProjectParameterPatch {
  const patch: ProjectParameterPatch = {}
  if (!rawText || !rawText.trim()) return patch

  // Prefer lines that explicitly discuss budget to avoid grabbing KPI numbers
  const lines = rawText.split(/\r?\n/)
  const budgetLine = lines.find((l) => /(预算|总价|经费|费用|报价)/.test(l))
  const budget =
    (budgetLine && parseBudgetFromText(budgetLine, opts)) ||
    parseBudgetFromText(rawText, { ...opts, requireExplicitLabel: true })
  if (budget) {
    patch.budgetMin = budget.budgetMin
    patch.budgetMax = budget.budgetMax
  }

  const areaLine = lines.find((l) => /(面积|场地|㎡|平米|平方米|展位)/i.test(l))
  const area = (areaLine && parseAreaFromText(areaLine)) || parseAreaFromText(rawText)
  if (area) patch.venueAreaSqm = area

  const cityLine = lines.find((l) => /(城市|地点|地址|场地|商圈|展馆)/.test(l))
  const city = (cityLine && parseCityFromText(cityLine)) || parseCityFromText(rawText)
  if (city) patch.city = city

  const dateLine = lines.find((l) => /(日期|时间|档期|开展|举办|上线|活动期)/.test(l))
  const date =
    (dateLine && parseDateFromText(dateLine, opts?.fallbackYear)) ||
    parseDateFromText(rawText, opts?.fallbackYear)
  if (date) patch.targetDate = date

  const typeLine = lines.find((l) => /(类型|形式|项目|活动|快闪|路演|巡展|展会|pop-?up)/i.test(l))
  const eventType = typeLine ? parseEventTypeFromText(typeLine) : null
  if (eventType) patch.eventType = eventType

  const venueLine = lines.find((l) => /(场地|地点|中庭|广场|展馆|独栋)/.test(l))
  const venueType = venueLine ? parseVenueTypeFromText(venueLine) : null
  if (venueType) patch.venueType = venueType

  return patch
}

export function inferQuestionTargetField(question: AlignmentQuestion): AlignmentTargetField | undefined {
  if (question.targetField) return question.targetField
  const head = `${question.category} ${question.question}`
  if (/(预算|总价|经费|费用|报价)/.test(head)) return 'budget'
  if (/(面积|平米|平方米|㎡|场地规模|场地大小)/i.test(head)) return 'venueAreaSqm'
  if (/(开展日|日期|档期|开展时间|活动时间|举办时间)/.test(head)) return 'targetDate'
  if (/(落地城市|举办城市|活动城市|城市|地点|商圈)/.test(head)) return 'city'
  if (/(活动类型|项目类型|活动形式|场景类型|快闪还是|路演还是|展会还是)/.test(head)) return 'eventType'
  if (/(场地类型|室内外|室内还是户外|场地性质)/.test(head)) return 'venueType'
  return undefined
}

function isInclusionScopeOnlyQuestion(question: AlignmentQuestion): boolean {
  if (question.targetField === 'budget') return false
  const text = `${question.category} ${question.question}`
  const asksInclusion = /(是否包含|含不含|包不包含|包含哪些|是否涵盖|是否计入|包含.*人力|包含.*礼品|包含.*场租)/.test(
    text
  )
  const asksAmountClarification =
    /(不一致|冲突|为准|差异|修正|调整|变更|实际预算|总预算(?:为|是|多少)|确认预算金额|预算金额|预算区间|预算口径冲突)/.test(
      text
    )
  return asksInclusion && !asksAmountClarification
}

function normalizePatchBounds(
  patch: ProjectParameterPatch,
  project: Project
): ProjectParameterPatch {
  const out: ProjectParameterPatch = {}
  if (patch.eventType && patch.eventType !== project.eventType) out.eventType = patch.eventType
  if (patch.city && patch.city.trim() && patch.city.trim() !== project.city.trim()) {
    out.city = patch.city.trim()
  }
  if (patch.targetDate && patch.targetDate.trim() && patch.targetDate.trim() !== project.targetDate) {
    out.targetDate = patch.targetDate.trim()
  }
  if (patch.venueType && patch.venueType.trim() && patch.venueType.trim() !== project.venueType.trim()) {
    out.venueType = patch.venueType.trim()
  }
  if (
    typeof patch.venueAreaSqm === 'number' &&
    Number.isFinite(patch.venueAreaSqm) &&
    patch.venueAreaSqm > 0 &&
    patch.venueAreaSqm !== project.venueAreaSqm
  ) {
    out.venueAreaSqm = Math.round(patch.venueAreaSqm)
  }

  let nextMin = patch.budgetMin
  let nextMax = patch.budgetMax
  if (nextMin !== undefined || nextMax !== undefined) {
    const min = nextMin ?? project.budgetMin
    const max = nextMax ?? project.budgetMax
    const safeMin = Math.min(min, max)
    const safeMax = Math.max(min, max)
    if (safeMin !== project.budgetMin || safeMax !== project.budgetMax) {
      out.budgetMin = safeMin
      out.budgetMax = safeMax
    }
  }
  return out
}

function extractPatchFromBriefSideOfQuestion(
  questionText: string,
  field: AlignmentTargetField,
  project: Project
): ProjectParameterPatch {
  const fallbackYear = Number(project.targetDate?.slice(0, 4)) || new Date().getFullYear()
  // Try locating the clause after "Brief" / "需求书" inside the question first
  const briefClauseMatch = questionText.match(/(?:brief|需求书|原稿|文档)[^，,。；;？?]{0,36}/i)
  const clause = briefClauseMatch?.[0] || ''
  const rawBrief = project.brief.rawText || ''

  if (field === 'budget') {
    const fromClause = clause
      ? parseBudgetFromText(clause, { currentMin: project.budgetMin, currentMax: project.budgetMax })
      : null
    if (fromClause) return fromClause
    const fromBrief = extractProjectParametersFromText(rawBrief, {
      currentMin: project.budgetMin,
      currentMax: project.budgetMax,
      fallbackYear
    })
    if (fromBrief.budgetMin !== undefined || fromBrief.budgetMax !== undefined) {
      return { budgetMin: fromBrief.budgetMin, budgetMax: fromBrief.budgetMax }
    }
  } else if (field === 'venueAreaSqm') {
    const area = (clause && parseAreaFromText(clause)) || extractProjectParametersFromText(rawBrief).venueAreaSqm
    if (area) return { venueAreaSqm: area }
  } else if (field === 'city') {
    const city = (clause && parseCityFromText(clause)) || extractProjectParametersFromText(rawBrief).city
    if (city) return { city }
  } else if (field === 'targetDate') {
    const date =
      (clause && parseDateFromText(clause, fallbackYear)) ||
      extractProjectParametersFromText(rawBrief, { fallbackYear }).targetDate
    if (date) return { targetDate: date }
  } else if (field === 'eventType') {
    const et = (clause && parseEventTypeFromText(clause)) || extractProjectParametersFromText(rawBrief).eventType
    if (et) return { eventType: et }
  } else if (field === 'venueType') {
    const vt = (clause && parseVenueTypeFromText(clause)) || extractProjectParametersFromText(rawBrief).venueType
    if (vt) return { venueType: vt }
  }
  return {}
}

function parseExplicitFieldFromAnswer(
  answerText: string,
  field: AlignmentTargetField | undefined,
  question: AlignmentQuestion,
  project: Project,
  isCustomAnswer: boolean
): ProjectParameterPatch {
  const trimmed = answerText.trim()
  if (!trimmed || ASK_CLIENT_CUE.test(trimmed)) return {}
  if (KEEP_PROJECT_CUE.test(trimmed) && !/\d/.test(trimmed)) return {}

  const fallbackYear = Number(project.targetDate?.slice(0, 4)) || new Date().getFullYear()
  const patch: ProjectParameterPatch = {}

  // 1. If answer explicitly points to raw Brief (e.g. "以原始 Brief 为准") without stating a number
  if (USE_BRIEF_CUE.test(trimmed) && field) {
    const fromBrief = extractPatchFromBriefSideOfQuestion(question.question, field, project)
    Object.assign(patch, fromBrief)
  }

  // 2. Budget extraction (with strict anti-false-positive protection for inclusion questions)
  const allowBudget =
    field === 'budget' ||
    (isCustomAnswer && /(总预算|项目预算|实际预算|整体预算|预算改为|预算调整为|预算确认为|预算上限|预算为)/.test(trimmed))
  if (allowBudget) {
    const inclusionOnly = isInclusionScopeOnlyQuestion(question)
    const explicitTotalBudget =
      /(总预算|项目预算|实际预算|整体预算|总价|预算改为|预算调整为|预算确认为|预算上限|预算为|按.*万执行|以.*万为准)/.test(
        trimmed
      )
    if (!inclusionOnly || explicitTotalBudget) {
      const parsed = parseBudgetFromText(trimmed, {
        currentMin: project.budgetMin,
        currentMax: project.budgetMax
      })
      if (parsed) {
        patch.budgetMin = parsed.budgetMin
        patch.budgetMax = parsed.budgetMax
      }
    }
  }

  // 3. Venue area extraction
  if (field === 'venueAreaSqm' || (isCustomAnswer && /(面积|场地).{0,8}\d+\s*(?:㎡|平)/i.test(trimmed))) {
    const area = parseAreaFromText(trimmed)
    if (area) patch.venueAreaSqm = area
  }

  // 4. Target date extraction
  if (field === 'targetDate' || (isCustomAnswer && /(日期|档期|开展|时间)/.test(trimmed))) {
    const date = parseDateFromText(trimmed, fallbackYear)
    if (date) patch.targetDate = date
  }

  // 5. City extraction
  if (field === 'city' || (isCustomAnswer && /(城市|地点|改在|改为|定在)/.test(trimmed))) {
    const city = parseCityFromText(trimmed)
    if (city) patch.city = city
  }

  // 6. Event type extraction (strictly guarded so "reuse for roadshow" doesn't flip popup -> roadshow)
  if (field === 'eventType') {
    const et = parseEventTypeFromText(trimmed)
    if (et) patch.eventType = et
  }

  // 7. Venue type extraction
  if (field === 'venueType') {
    const vt = parseVenueTypeFromText(trimmed)
    if (vt) patch.venueType = vt
  }

  return patch
}

/**
 * Derives project parameter updates from a single answered AlignmentQuestion.
 * Priority:
 * 1. Explicit structured `optionPatches` for selected options
 * 2. Inferred parameter values from selected options (including "以 Brief 为准")
 * 3. Custom answer text (highest priority when user types explicit corrections!)
 */
export function deriveProjectPatchFromQuestion(
  project: Project,
  question: AlignmentQuestion
): ProjectParameterPatch {
  if (question.status !== 'answered') return {}
  const field = inferQuestionTargetField(question)
  const combined: ProjectParameterPatch = {}

  for (const opt of question.selectedOptions) {
    const explicitPatch = question.optionPatches?.[opt]
    if (explicitPatch) {
      Object.assign(combined, explicitPatch)
    } else {
      Object.assign(combined, parseExplicitFieldFromAnswer(opt, field, question, project, false))
    }
  }

  if (question.customAnswer.trim()) {
    Object.assign(
      combined,
      parseExplicitFieldFromAnswer(question.customAnswer, field, question, project, true)
    )
  }

  return normalizePatchBounds(combined, project)
}

export function applyProjectParameterPatch(
  project: Project,
  patch: ProjectParameterPatch
): { project: Project; changed: boolean; changes: string[] } {
  const normalized = normalizePatchBounds(patch, project)
  const changes = describeProjectPatch(normalized)
  if (changes.length === 0) {
    return { project, changed: false, changes: [] }
  }
  return {
    project: {
      ...project,
      ...normalized
    },
    changed: true,
    changes
  }
}

export function reconcileProjectFromQuestion(
  project: Project,
  question: AlignmentQuestion
): { project: Project; patch: ProjectParameterPatch; changed: boolean; changes: string[] } {
  const patch = deriveProjectPatchFromQuestion(project, question)
  const applied = applyProjectParameterPatch(project, patch)
  return { ...applied, patch }
}

export function reconcileProjectFromAllAlignmentQuestions(
  project: Project
): { project: Project; patch: ProjectParameterPatch; changed: boolean; changes: string[] } {
  let current = project
  const mergedPatch: ProjectParameterPatch = {}
  for (const q of project.brief.alignmentQuestions) {
    if (q.status !== 'answered') continue
    const patch = deriveProjectPatchFromQuestion(current, q)
    const res = applyProjectParameterPatch(current, patch)
    if (res.changed) {
      current = res.project
      Object.assign(mergedPatch, patch)
    }
  }
  const changes = describeProjectPatch(normalizePatchBounds(mergedPatch, project))
  return {
    project: current,
    patch: normalizePatchBounds(mergedPatch, project),
    changed: changes.length > 0,
    changes
  }
}

export function describeProjectPatch(patch: ProjectParameterPatch): string[] {
  const parts: string[] = []
  if (patch.budgetMin !== undefined || patch.budgetMax !== undefined) {
    const min = patch.budgetMin ?? patch.budgetMax ?? 0
    const max = patch.budgetMax ?? patch.budgetMin ?? 0
    parts.push(`预算 ${formatBudgetDisplay(min, max)}`)
  }
  if (patch.city) parts.push(`城市 ${patch.city}`)
  if (patch.venueAreaSqm) parts.push(`面积 ${patch.venueAreaSqm}㎡`)
  if (patch.venueType) parts.push(`场地 ${patch.venueType}`)
  if (patch.targetDate) parts.push(`开展日 ${patch.targetDate}`)
  if (patch.eventType) parts.push(`类型 ${EVENT_DOMAIN_PRESETS[patch.eventType].shortLabel}`)
  return parts
}

/**
 * Generates deterministic conflict-clarification AlignmentQuestions whenever raw Brief text
 * explicitly states budget/city/area/date/eventType that differs from the current Project settings.
 */
export function buildDiscrepancyAlignmentQuestions(project: Project): AlignmentQuestion[] {
  const fallbackYear = Number(project.targetDate?.slice(0, 4)) || new Date().getFullYear()
  const briefParams = extractProjectParametersFromText(project.brief.rawText, {
    currentMin: project.budgetMin,
    currentMax: project.budgetMax,
    fallbackYear
  })
  const questions: AlignmentQuestion[] = []
  const ts = Date.now()

  if (
    briefParams.budgetMin !== undefined &&
    briefParams.budgetMax !== undefined &&
    (briefParams.budgetMin !== project.budgetMin || briefParams.budgetMax !== project.budgetMax)
  ) {
    const briefLabel = formatBudgetDisplay(briefParams.budgetMin, briefParams.budgetMax)
    const projLabel = formatBudgetDisplay(project.budgetMin, project.budgetMax)
    const optBrief = `以 Brief 中的 ${briefLabel} 为准`
    const optProj = `沿用项目原设定 ${projLabel}`
    questions.push({
      id: `aq-diff-budget-${ts}`,
      category: '预算冲突确认',
      question: `项目当前设定预算为 ${projLabel}，但原始 Brief 中提到预算为 ${briefLabel}，请确认以哪一口径为准？`,
      rationale: '确认后将自动同步回项目预算红线，直接影响后续策略规模与报价核算。',
      selectionMode: 'single',
      targetField: 'budget',
      suggestedOptions: [optBrief, optProj, '待向客户进一步确认'],
      optionPatches: {
        [optBrief]: { budgetMin: briefParams.budgetMin, budgetMax: briefParams.budgetMax },
        [optProj]: { budgetMin: project.budgetMin, budgetMax: project.budgetMax }
      },
      selectedOptions: [],
      customAnswer: '',
      status: 'pending'
    })
  }

  if (
    briefParams.venueAreaSqm !== undefined &&
    briefParams.venueAreaSqm !== project.venueAreaSqm
  ) {
    const optBrief = `以 Brief 中的 ${briefParams.venueAreaSqm}㎡ 为准`
    const optProj = `沿用项目原设定 ${project.venueAreaSqm}㎡`
    questions.push({
      id: `aq-diff-area-${ts}`,
      category: '场地面积确认',
      question: `项目当前设定面积为 ${project.venueAreaSqm}㎡，但原始 Brief 中写明约 ${briefParams.venueAreaSqm}㎡，以哪个为准？`,
      rationale: '面积差异会直接改变空间分区配比与主体搭建单价估算。',
      selectionMode: 'single',
      targetField: 'venueAreaSqm',
      suggestedOptions: [optBrief, optProj, '待现场复尺确认'],
      optionPatches: {
        [optBrief]: { venueAreaSqm: briefParams.venueAreaSqm },
        [optProj]: { venueAreaSqm: project.venueAreaSqm }
      },
      selectedOptions: [],
      customAnswer: '',
      status: 'pending'
    })
  }

  if (briefParams.city && !project.city.includes(briefParams.city)) {
    const optBrief = `以 Brief 中的 ${briefParams.city} 为准`
    const optProj = `沿用项目原设定 ${project.city}`
    questions.push({
      id: `aq-diff-city-${ts}`,
      category: '落地城市确认',
      question: `项目当前设定城市为「${project.city}」，但原始 Brief 提到「${briefParams.city}」，请确认实际落地城市？`,
      rationale: '落地城市直接决定搭建人工、物流成本与商场/展馆报馆规范。',
      selectionMode: 'single',
      targetField: 'city',
      suggestedOptions: [optBrief, optProj, '多城巡展（以 Brief 为准）'],
      optionPatches: {
        [optBrief]: { city: briefParams.city },
        [optProj]: { city: project.city }
      },
      selectedOptions: [],
      customAnswer: '',
      status: 'pending'
    })
  }

  if (briefParams.targetDate && briefParams.targetDate !== project.targetDate) {
    const optBrief = `以 Brief 中的 ${briefParams.targetDate} 为准`
    const optProj = project.targetDate
      ? `沿用项目原设定 ${project.targetDate}`
      : '暂不固定开展日期'
    questions.push({
      id: `aq-diff-date-${ts}`,
      category: '开展日期确认',
      question: `项目当前设定开展日为「${project.targetDate || '未设置'}」，但原始 Brief 中时间为「${briefParams.targetDate}」，以哪一日期为准？`,
      rationale: '开展日期是倒排里程碑与报馆审图截止日计算的基准点。',
      selectionMode: 'single',
      targetField: 'targetDate',
      suggestedOptions: [optBrief, optProj, '待向客户确认最终档期'],
      optionPatches: {
        [optBrief]: { targetDate: briefParams.targetDate },
        ...(project.targetDate ? { [optProj]: { targetDate: project.targetDate } } : {})
      },
      selectedOptions: [],
      customAnswer: '',
      status: 'pending'
    })
  }

  return questions
}
