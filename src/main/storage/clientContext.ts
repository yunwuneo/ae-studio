import { EVENT_DOMAIN_PRESETS } from '../../shared/presets'
import type {
  ClientCaseEventType,
  ClientCaseOwnership,
  ClientCooperationStatus,
  ClientPastCase,
  ClientProfile,
  LibraryItem,
  Project,
  StakeholderDecisionPower
} from '../../shared/types'

const STATUS_LABELS: Record<ClientCooperationStatus, string> = {
  active: '合作中',
  pitching: '比稿推进中',
  prospect: '潜在储备',
  paused: '暂缓跟进'
}

const POWER_LABELS: Record<StakeholderDecisionPower, string> = {
  final: '最终拍板人',
  key_influencer: '核心推动者',
  executor: '日常对接人',
  procurement: '采购 / 法务'
}

const OWNERSHIP_LABELS: Record<ClientCaseOwnership, string> = {
  ours: '我们做的（我方历史承接）',
  external: '别家做的（其他代理 / 公开案例）',
  inhouse: '品牌自办 / 官方活动'
}

const CASE_EVENT_LABELS: Record<ClientCaseEventType, string> = {
  popup: '快闪 Pop-up',
  roadshow: '路演巡展',
  booth: '小型展会',
  other: '其他线下活动'
}

function cleanInline(text: string, maxLen = 400): string {
  return text.replace(/```/g, "'''").replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

function formatPastCaseLines(c: ClientPastCase): string[] {
  const metaParts = [
    CASE_EVENT_LABELS[c.eventType],
    c.date,
    c.city,
    c.venue,
    c.areaSqm ? `${c.areaSqm}㎡` : '',
    c.budgetRange ? `预算 ${c.budgetRange}` : '',
    c.agencyName ? `执行方：${c.agencyName}` : '',
    c.rating ? `评分 ${c.rating}/5` : ''
  ].filter(Boolean)

  const lines: string[] = [
    `### ${c.title || '未命名案例'}（${OWNERSHIP_LABELS[c.ownership]}）`,
    metaParts.length > 0 ? `- **基础信息**：${metaParts.join(' · ')}` : '',
    c.themeAndConcept ? `- **主题与视觉概念**：${cleanInline(c.themeAndConcept, 500)}` : '',
    c.highlights.length > 0 ? `- **亮点与成功点**：${c.highlights.join('；')}` : '',
    c.weaknesses.length > 0 ? `- **不足与踩坑教训**：${c.weaknesses.join('；')}` : '',
    c.outcomeMetrics ? `- **效果与数据反馈**：${cleanInline(c.outcomeMetrics, 300)}` : '',
    c.clientFeedback ? `- **客户内部反馈**：${cleanInline(c.clientFeedback, 300)}` : '',
    c.takeawaysForUs ? `- **下次提案启示**：${cleanInline(c.takeawaysForUs, 400)}` : '',
    c.tags.length > 0 ? `- **标签**：${c.tags.join(' / ')}` : '',
    c.sourceUrl ? `- **来源链接**：${c.sourceUrl}` : ''
  ].filter(Boolean)

  return lines
}

/**
 * Renders the complete Client Brain Markdown dossier for `.ae-context/client-brain.md`,
 * client-level AI analysis, and Markdown export.
 */
export function renderClientDossierMarkdown(
  client: ClientProfile,
  projects: Project[] = [],
  libraryItems: LibraryItem[] = []
): string {
  const clientProjects = projects.filter((p) => p.clientId === client.id)
  const clientAssets = libraryItems.filter((item) => item.linkedClientIds.includes(client.id))

  const lines: string[] = [
    `# 客户大脑全案档案：${client.name}${client.englishName ? ` (${client.englishName})` : ''}`,
    '',
    '## 一、品牌基础定位与视觉 DNA',
    `- **所属行业**：${client.industry || '未填写'}`,
    client.brandTier ? `- **品牌定位 / 价位带**：${client.brandTier}` : '',
    `- **合作状态**：${STATUS_LABELS[client.cooperationStatus] || client.cooperationStatus}`,
    client.positioning ? `- **品牌定位与价值主张**：${cleanInline(client.positioning, 600)}` : '',
    client.coreProducts.length > 0 ? `- **核心产品线 / SKU**：${client.coreProducts.join('、')}` : '',
    `- **品牌调性**：${client.brandTone.join(' / ') || '未填写'}`,
    `- **视觉与材质关键词**：${client.visualKeywords.join(' / ') || '未填写'}`,
    client.brandColors.length > 0
      ? `- **品牌 VI 色板**：${client.brandColors
          .map((sw) => `${sw.name} (${sw.hex}${sw.usage ? ` · ${sw.usage}` : ''})`)
          .join('；')}`
      : '',
    `- **目标客群**：${client.targetAudience || '未填写'}`,
    client.preferredEventTypes.length > 0
      ? `- **高频线下活动类型**：${client.preferredEventTypes
          .map((t) => EVENT_DOMAIN_PRESETS[t].shortLabel)
          .join(' / ')}`
      : '',
    client.typicalBudgetRange ? `- **常规单场预算区间**：${client.typicalBudgetRange}` : '',
    client.preferredCities.length > 0
      ? `- **高频落地城市 / 商圈**：${client.preferredCities.join('、')}`
      : '',
    client.preferredVenues.length > 0
      ? `- **偏好场地类型**：${client.preferredVenues.join('、')}`
      : ''
  ].filter(Boolean)

  if (client.channels.length > 0) {
    lines.push('', '### 官方阵地与社媒参考')
    for (const ch of client.channels) {
      lines.push(
        `- **${ch.platform}**：${ch.handle}${ch.url ? ` (${ch.url})` : ''}`
      )
    }
  }

  if (client.competitors.length > 0) {
    lines.push('', '### 主要竞品与对标品牌')
    for (const comp of client.competitors) {
      lines.push(
        `- **${comp.name}**${comp.positioning ? `（${comp.positioning}）` : ''}${comp.note ? `：${cleanInline(comp.note, 260)}` : ''}`
      )
    }
  }

  lines.push('', '## 二、关键决策人与组织偏好')
  if (client.stakeholders.length === 0) {
    lines.push('（暂无决策人记录）')
  } else {
    for (const s of client.stakeholders) {
      const power = s.decisionPower ? ` · ${POWER_LABELS[s.decisionPower]}` : ''
      const extras = [
        s.aestheticPref ? `审美偏好「${s.aestheticPref}」` : '',
        s.coreConcern ? `核心关切「${s.coreConcern}」` : '',
        s.communicationStyle ? `沟通习惯「${s.communicationStyle}」` : '',
        s.taboos ? `个人雷区「${s.taboos}」` : ''
      ].filter(Boolean)
      lines.push(`- **${s.name}（${s.role}${power}）**：${extras.join('；') || '无补充'}`)
    }
  }

  lines.push('', '## 三、绝对红线与协作备忘')
  if (client.redlines.length > 0) {
    for (const r of client.redlines) {
      lines.push(`- ${r}`)
    }
  } else {
    lines.push('（暂无明确红线记录）')
  }
  if (client.approvalFlow) {
    lines.push('', `- **审批 / 打样 / 付款流程习惯**：${cleanInline(client.approvalFlow, 600)}`)
  }
  if (client.notes) {
    lines.push(`- **AE 私域备注**：${cleanInline(client.notes, 800)}`)
  }

  lines.push('', '## 四、过往案例库（我方承接 & 别家 / 公开案例）')
  if (client.pastCases.length === 0) {
    lines.push('（暂未录入过往案例）')
  } else {
    const ours = client.pastCases.filter((c) => c.ownership === 'ours')
    const external = client.pastCases.filter((c) => c.ownership === 'external')
    const inhouse = client.pastCases.filter((c) => c.ownership === 'inhouse')
    lines.push(
      `共收录 ${client.pastCases.length} 个过往案例（我们做的 ${ours.length} 个 · 别家做的 ${external.length} 个 · 品牌自办 ${inhouse.length} 个）。`
    )
    for (const c of [...ours, ...external, ...inhouse]) {
      lines.push('', ...formatPastCaseLines(c))
    }
  }

  if (clientProjects.length > 0) {
    lines.push('', '## 五、当前工作空间关联项目')
    for (const p of clientProjects.slice(0, 10)) {
      const primary = p.strategies.find((s) => s.isPrimary) || p.strategies[0]
      lines.push(
        `- **${p.name}**（${EVENT_DOMAIN_PRESETS[p.eventType].shortLabel} · ${p.city} · ${p.venueAreaSqm}㎡ · ¥${(p.budgetMin / 10000).toFixed(0)}-${(p.budgetMax / 10000).toFixed(0)}万${primary ? ` · 主推方向：${primary.title}` : ''}）`
      )
    }
  }

  if (client.referenceLinks.length > 0 || clientAssets.length > 0) {
    lines.push('', '## 六、品牌参考资料与关联资产')
    for (const link of client.referenceLinks.slice(0, 15)) {
      lines.push(
        `- [参考链接/${link.category}] **${link.title}**${link.url ? ` (${link.url})` : ''}${link.note ? `：${cleanInline(link.note, 200)}` : ''}`
      )
    }
    for (const item of clientAssets.slice(0, 15)) {
      const detail = [
        item.description ? cleanInline(item.description, 160) : '',
        item.summaryNotes ? `批注：${cleanInline(item.summaryNotes, 200)}` : '',
        item.highlights.length > 0 ? `亮点：${item.highlights.slice(0, 3).join(' / ')}` : '',
        item.extractedExcerpt ? `文档摘录：${cleanInline(item.extractedExcerpt, 240)}` : ''
      ]
        .filter(Boolean)
        .join('；')
      lines.push(
        `- [资产库/${item.kind}] **${item.title}**${detail ? ` — ${detail}` : ''}`
      )
    }
  }

  if (client.brandAnalysis) {
    const a = client.brandAnalysis
    lines.push(
      '',
      '## 七、AI 全局品牌洞察（最新）',
      `> 生成时间：${a.generatedAt}`,
      '',
      `**全局总评**：${a.executiveSummary}`,
      a.brandPatternInsights.length > 0
        ? `\n**品牌打法规律**：\n${a.brandPatternInsights.map((i) => `- ${i}`).join('\n')}`
        : '',
      a.pitfallsAndSaturation.length > 0
        ? `\n**历史踩坑与雷同预警**：\n${a.pitfallsAndSaturation.map((i) => `- ${i}`).join('\n')}`
        : '',
      a.opportunityGaps.length > 0
        ? `\n**差异化破局机会**：\n${a.opportunityGaps.map((i) => `- ${i}`).join('\n')}`
        : '',
      a.stakeholderPitchStrategy.length > 0
        ? `\n**决策人提案攻略**：\n${a.stakeholderPitchStrategy.map((i) => `- ${i}`).join('\n')}`
        : ''
    )
  }

  return lines.join('\n')
}

/**
 * Compact digest for injection into system prompts and client-scoped chat.
 */
export function buildClientPromptSummary(client: ClientProfile): string {
  const parts: string[] = [
    `品牌：${client.name}${client.englishName ? ` (${client.englishName})` : ''}（${client.industry}${client.brandTier ? ` · ${client.brandTier}` : ''}）`,
    client.positioning ? `定位：${cleanInline(client.positioning, 160)}` : '',
    client.brandTone.length > 0 ? `调性：${client.brandTone.join('、')}` : '',
    client.visualKeywords.length > 0 ? `视觉：${client.visualKeywords.join('、')}` : '',
    client.typicalBudgetRange ? `常规预算：${client.typicalBudgetRange}` : '',
    client.redlines.length > 0 ? `红线：${client.redlines.join('；')}` : ''
  ].filter(Boolean)

  if (client.pastCases.length > 0) {
    const caseBriefs = client.pastCases.slice(0, 6).map((c) => {
      const ownerTag = c.ownership === 'ours' ? '我方做过' : c.ownership === 'external' ? `别家做过${c.agencyName ? `(${c.agencyName})` : ''}` : '品牌自办'
      const lessons = c.weaknesses.slice(0, 2).join('/')
      return `[${ownerTag}] ${c.title}${c.date ? `(${c.date})` : ''}${lessons ? `，痛点：${lessons}` : ''}`
    })
    parts.push(`过往案例(${client.pastCases.length}个)：${caseBriefs.join('；')}`)
  }

  if (client.brandAnalysis?.executiveSummary) {
    parts.push(`全局洞察结论：${cleanInline(client.brandAnalysis.executiveSummary, 220)}`)
  }

  return parts.join('｜')
}
