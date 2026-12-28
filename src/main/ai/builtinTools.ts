import { EVENT_DOMAIN_PRESETS } from '../../shared/presets'
import type { EventType } from '../../shared/types'
import { executeAgentToolCall, type AgentToolContext } from './tools'

const CITY_RE = /(上海|北京|深圳|广州|杭州|成都|南京|苏州|武汉|重庆|西安|厦门|长沙|青岛|天津|宁波|郑州|合肥)/

function parseEventType(text: string): EventType {
  if (/路演|巡展|多城|roadshow/i.test(text)) return 'roadshow'
  if (/展会|展位|特装|报馆|参展|booth/i.test(text)) return 'booth'
  return 'popup'
}

function parseBudgetRange(text: string): { budgetMin?: number; budgetMax?: number } {
  const range = text.match(/(\d+(?:\.\d+)?)\s*[-~～至到]\s*(\d+(?:\.\d+)?)\s*万/)
  if (range) {
    const a = Math.round(Number(range[1]) * 10000)
    const b = Math.round(Number(range[2]) * 10000)
    if (a > 0 && b > 0) return { budgetMin: Math.min(a, b), budgetMax: Math.max(a, b) }
  }
  const singleWan = text.match(/(?:预算|费用|控制在|上限|改为|调到|大约|约)?\s*(\d+(?:\.\d+)?)\s*万/)
  if (singleWan) {
    const val = Math.round(Number(singleWan[1]) * 10000)
    if (val > 0) return { budgetMin: Math.round(val * 0.8), budgetMax: val }
  }
  const singleYuan = text.match(/(?:单价|金额|价格|费用)\s*(?:为|是|改到|改为)?\s*(\d{3,7})\s*元?/)
  if (singleYuan) {
    const val = Number(singleYuan[1])
    if (val > 0) return { budgetMin: val, budgetMax: val }
  }
  return {}
}

function parseArea(text: string): number | undefined {
  const m = text.match(/(\d{2,4})\s*(?:㎡|平米|平方米|平)/)
  return m ? Number(m[1]) : undefined
}

function parseDate(text: string): string | undefined {
  const m = text.match(/(20\d{2}[-/.年]\d{1,2}[-/.月]\d{1,2})/)
  if (!m) return undefined
  const nums = m[1].match(/\d+/g)
  if (!nums || nums.length !== 3) return undefined
  return `${nums[0]}-${nums[1].padStart(2, '0')}-${nums[2].padStart(2, '0')}`
}

function extractQuotedOrNamed(text: string, patterns: RegExp[]): string | undefined {
  for (const re of patterns) {
    const m = text.match(re)
    const candidate = m?.[1]?.trim().replace(/^[「『"“《]+|[」』"”》]+$/g, '').trim()
    if (candidate && candidate.length >= 1 && candidate.length <= 48) {
      return candidate
    }
  }
  return undefined
}

function formatNumber(n: number): string {
  return n.toLocaleString('zh-CN')
}

/**
 * Deterministic offline tool router used when provider falls back to `builtin-demo`.
 * Executes real AE Studio tools so full-app read/write works even without external LLMs.
 */
export async function tryRunBuiltinAgentTools(
  rawMessage: string,
  ctx: AgentToolContext
): Promise<string | null> {
  const text = rawMessage.trim()
  if (!text) return null

  const wantsCreate = /(创建|新建|添加|新增|建立|立项|录入|加一个|建一个|建个|加个|记一条|收藏)/.test(text)
  const mentionsClient = /(客户|品牌|甲方)/.test(text)
  const mentionsProject = /(项目|快闪|pop-?up|路演|巡展|展会|展位|活动)/i.test(text)
  const mentionsLibrary = /(资产|灵感|参考库|笔记)/.test(text)

  const wantsCreateClient =
    /(?:创建|新建|添加|新增|建立|录入|建一个|建个|加一个|加个)[^，,。；;\n]{0,8}(?:新)?(?:客户|品牌|甲方)|(?:、|和|与|及)\s*(?:一个|个)?新(?:客户|品牌)/.test(
      text
    )
  const wantsCreateProject =
    /(?:创建|新建|添加|新增|建立|立项|建一个|建个|加一个|加个)[^，,。；;\n]{0,12}(?:项目|快闪|pop-?up|路演|巡展|展会|展位|活动)|(?:、|和|与|及)\s*(?:一个|个)?新(?:项目|活动)/i.test(
      text
    )

  // 1. Compound or single Client + Project creation
  if (wantsCreate && (wantsCreateClient || wantsCreateProject) && !/(报价|预算项|物料|里程碑|倒排|节点|追问|ppt|幻灯片)/i.test(text)) {
    const lines: string[] = []
    let createdClientId: string | undefined
    let createdClientName: string | undefined

    if (wantsCreateClient) {
      const parsedName = extractQuotedOrNamed(text, [
        /(?:客户|品牌)(?:名称|名叫|叫|为|是|[：:])\s*[「『"“]?([^，,。；;\n」』"”\s]{1,30})/,
        /(?:创建|新建|添加)(?:一个|个)?(?:新)?(?:客户|品牌)\s*[「『"“]([^」』"”]{1,30})[」』"”]/,
        /(?:创建|新建|添加)(?:一个|个)?(?:新)?(?:客户|品牌)\s*([^，,。；;\n、与和及\s]{2,24})/
      ])
      const badGeneric = /^(和|与|及|、|新项目|项目|快闪|路演|展会|并|再|同时)$/
      const clientName =
        parsedName && !badGeneric.test(parsedName)
          ? parsedName
          : `新品牌客户 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '')}`

      const industry =
        extractQuotedOrNamed(text, [
          /行业(?:为|是|[：:])\s*([^，,。；;\n]{2,24})/
        ]) || '消费品与生活方式'

      const tone = extractQuotedOrNamed(text, [
        /(?:调性|风格)(?:为|是|[：:])\s*([^，,。；;\n]{2,40})/
      ])

      const res = await executeAgentToolCall(
        'create_client',
        {
          name: clientName,
          industry,
          brandTone: tone ? tone.split(/[、/ ]+/).filter(Boolean) : ['质感克制', '年轻审美']
        },
        ctx
      )
      if (res.outcome.ok) {
        createdClientId = res.outcome.entityId
        createdClientName = res.outcome.entityName
        lines.push(`- **已创建客户**：**${createdClientName}**（行业：${industry}）`)
      } else {
        lines.push(`- 客户创建未成功：${res.outcome.error}`)
      }
    }

    if (wantsCreateProject) {
      const eventType = parseEventType(text)
      const city = text.match(CITY_RE)?.[1] || '上海'
      const area = parseArea(text)
      const budget = parseBudgetRange(text)
      const targetDate = parseDate(text)

      const parsedProjName = extractQuotedOrNamed(text, [
        /项目(?:名称|名叫|叫|为|是|[：:])\s*[「『"“]?([^，,。；;\n」』"”]{2,36})/,
        /(?:叫|名为)\s*[「『"“]([^」』"”]{2,36})[」』"”]\s*的项目/,
        /(?:创建|新建|立项)(?:一个|个)?(?:新)?(?:项目|活动)\s*[「『"“]([^」』"”]{2,36})[」』"”]/,
        /(?:创建|新建|立项)(?:一个|个)?(?:新)?(?:快闪|路演|巡展|展会)?项目\s*([^，,。；;\n、与和及]{2,28})/
      ])

      const badProjGeneric = /^(和|与|及|、|新客户|客户|并|再|同时)$/
      let existingClientId = createdClientId
      let existingClientName = createdClientName
      if (!existingClientId) {
        const allClients = ctx.store.getSnapshot().clients
        const lowerText = text.toLowerCase()
        const found = allClients.find((c) => {
          const full = c.name.toLowerCase()
          if (lowerText.includes(full)) return true
          return full
            .split(/\s+/)
            .some((token) => token.length >= 2 && lowerText.includes(token))
        })
        if (found) {
          existingClientId = found.id
          existingClientName = found.name
        }
      }

      const projectName =
        parsedProjName && !badProjGeneric.test(parsedProjName)
          ? parsedProjName
          : existingClientName
            ? `${existingClientName} · ${city}${EVENT_DOMAIN_PRESETS[eventType].shortLabel}`
            : `${city}${EVENT_DOMAIN_PRESETS[eventType].shortLabel}新项目`

      const res = await executeAgentToolCall(
        'create_project',
        {
          name: projectName,
          clientId: existingClientId,
          eventType,
          city,
          targetDate,
          budgetMin: budget.budgetMin,
          budgetMax: budget.budgetMax,
          venueAreaSqm: area,
          rawBriefText: text.length >= 60 ? text : ''
        },
        ctx
      )
      if (res.outcome.ok) {
        lines.push(`- **已创建项目**：**${res.outcome.entityName}**（${res.outcome.summary}）`)
      } else {
        lines.push(`- 项目创建未成功：${res.outcome.error}`)
      }
    }

    if (lines.length > 0) {
      lines.push(
        '',
        '数据已实时同步至左侧栏与本地工作空间。你可以继续让我补充品牌红线、调整项目预算/日期，或直接输入 `/brief` 开始拆解需求。'
      )
      return lines.join('\n')
    }
  }

  // 2. Create library note / clip URL
  if (wantsCreate && mentionsLibrary) {
    const urlMatch = text.match(/https?:\/\/[^\s]+/i)
    const title =
      extractQuotedOrNamed(text, [
        /(?:标题|名叫|叫|为|是|[：:])\s*[「『"“]?([^，,。；;\n」』"”]{2,40})/,
        /[「『"“]([^」』"”]{2,40})[」』"”]/
      ]) || (urlMatch ? undefined : text.replace(/^(?:帮我|请)?(?:创建|新建|添加|新增|收藏|记一条).{0,8}/, '').slice(0, 36) || '新建灵感笔记')

    const res = await executeAgentToolCall(
      'create_library_item',
      {
        title,
        url: urlMatch?.[0],
        summaryNotes: text,
        linkedProjectIds: ctx.state.boundProjectId ? [ctx.state.boundProjectId] : []
      },
      ctx
    )
    if (res.outcome.ok) {
      return `已保存到个人资产库：**${res.outcome.entityName}**。\n\n可在「资产库」中继续补充标签、封面或关联到具体项目。`
    }
    return `保存资产未成功：${res.outcome.error}`
  }

  // 3. Add budget / material / milestone item to current project
  if (wantsCreate && /(报价|预算项|费用项)/.test(text)) {
    const budget = parseBudgetRange(text)
    const name =
      extractQuotedOrNamed(text, [
        /(?:报价项?|预算项?|费用项?)[：:为是]?\s*[「『"“]?([^，,。；;\n」』"”\d]{2,28})/,
        /[「『"“]([^」』"”]{2,28})[」』"”]/
      ]) || '新增预算分项'
    const res = await executeAgentToolCall(
      'upsert_budget_item',
      {
        name,
        unitPriceMin: budget.budgetMin ?? 10000,
        unitPriceMax: budget.budgetMax ?? 15000
      },
      ctx
    )
    return res.outcome.ok
      ? `${res.outcome.summary}。可在「03 报价物料」中继续细化规格。`
      : `新增报价项失败：${res.outcome.error}`
  }

  if (wantsCreate && /(物料|点位|展具)/.test(text)) {
    const budget = parseBudgetRange(text)
    const itemName =
      extractQuotedOrNamed(text, [
        /(?:物料|点位|展具)[：:为是]?\s*[「『"“]?([^，,。；;\n」』"”\d]{2,28})/,
        /[「『"“]([^」』"”]{2,28})[」』"”]/
      ]) || '新增点位物料'
    const res = await executeAgentToolCall(
      'upsert_material_item',
      {
        itemName,
        estimatedUnitPrice: budget.budgetMax ?? 10000
      },
      ctx
    )
    return res.outcome.ok
      ? `${res.outcome.summary}。可在「03 报价物料 → 物料点位」查看。`
      : `新增物料项失败：${res.outcome.error}`
  }

  // 4. Update project budget / date / city
  if (/(修改|更新|改为|调到|调整|变更)/.test(text) && /(预算|日期|开展|城市|面积|名称)/.test(text)) {
    const budget = parseBudgetRange(text)
    const targetDate = parseDate(text)
    const area = parseArea(text)
    const city = text.match(CITY_RE)?.[1]
    if (budget.budgetMin !== undefined || budget.budgetMax !== undefined || targetDate || area || city) {
      const res = await executeAgentToolCall(
        'update_project',
        {
          budgetMin: budget.budgetMin,
          budgetMax: budget.budgetMax,
          targetDate,
          venueAreaSqm: area,
          city
        },
        ctx
      )
      return res.outcome.ok
        ? `已更新项目 **${res.outcome.entityName}** 的基础参数。`
        : `更新项目失败：${res.outcome.error}`
    }
  }

  // 5. Export deliverables
  if (/(导出|生成文件|保存为)/.test(text) && /(ppt|pptx|excel|xlsx|报价表|markdown|md)/i.test(text)) {
    const format = /ppt|pptx/i.test(text)
      ? 'pptx'
      : /excel|xlsx|报价表/i.test(text)
        ? 'xlsx'
        : 'markdown'
    const res = await executeAgentToolCall('export_project_deliverable', { format }, ctx)
    if (res.outcome.ok) {
      const filePath = (res.outcome.data as { filePath?: string })?.filePath || ''
      return `已完成导出：**${res.outcome.entityName}**\n\n本地路径：\`${filePath}\``
    }
    return `导出失败：${res.outcome.error}`
  }

  // 6. Read queries (list clients / list projects / list library / workspace overview)
  if (/(查看|列出|有哪些|多少个|清单|列表|汇总|概览)/.test(text)) {
    if (mentionsClient && !mentionsProject) {
      const res = await executeAgentToolCall('list_clients', {}, ctx)
      const clients = ((res.outcome.data as { clients?: Array<{ name: string; industry: string; projectCount: number; redlines: string[] }> })?.clients || [])
      if (clients.length === 0) return '当前工作空间还没有客户档案，你可以直接让我「新建客户」。'
      return [
        `当前共有 **${clients.length}** 位客户：`,
        '',
        '| 客户名称 | 行业 | 项目数 | 红线条数 |',
        '| :--- | :--- | ---: | ---: |',
        ...clients.map((c) => `| **${c.name}** | ${c.industry} | ${c.projectCount} | ${c.redlines.length} |`)
      ].join('\n')
    }
    if (mentionsProject) {
      const res = await executeAgentToolCall('list_projects', {}, ctx)
      const projects = ((res.outcome.data as { projects?: Array<{ name: string; clientName: string; eventTypeLabel: string; city: string; budgetMin: number; budgetMax: number; stage: string }> })?.projects || [])
      if (projects.length === 0) return '当前工作空间还没有活动项目，你可以直接让我「新建项目」。'
      return [
        `当前共有 **${projects.length}** 个活动项目：`,
        '',
        '| 项目名称 | 客户 | 类型 | 城市 | 预算区间 |',
        '| :--- | :--- | :--- | :--- | ---: |',
        ...projects.map(
          (p) =>
            `| **${p.name}** | ${p.clientName || '未关联'} | ${p.eventTypeLabel} | ${p.city} | ¥${formatNumber(p.budgetMin)}–¥${formatNumber(p.budgetMax)} |`
        )
      ].join('\n')
    }
    if (mentionsLibrary) {
      const res = await executeAgentToolCall('list_library_items', { limit: 15 }, ctx)
      const items = ((res.outcome.data as { items?: Array<{ title: string; category: string; kind: string; isStarred: boolean }> })?.items || [])
      if (items.length === 0) return '当前个人资产库暂无条目。'
      return [
        `个人资产库共有 **${items.length}** 条匹配资产：`,
        '',
        ...items.map((i) => `- **${i.title}**（${i.category} · ${i.kind}${i.isStarred ? ' · 精选' : ''}）`)
      ].join('\n')
    }
  }

  // 7. Navigation requests
  if (/(打开|跳转|进入|切换到|去)/.test(text)) {
    if (/(客户大脑|客户页|客户列表)/.test(text)) {
      await executeAgentToolCall('navigate_to', { section: 'clients' }, ctx)
      return '已为你切换到「客户大脑」视图。'
    }
    if (/(全部项目|项目列表|项目页)/.test(text)) {
      await executeAgentToolCall('navigate_to', { section: 'projects' }, ctx)
      return '已为你切换到「项目」总览视图。'
    }
    if (/(资产库|灵感库)/.test(text)) {
      await executeAgentToolCall('navigate_to', { section: 'library' }, ctx)
      return '已为你切换到「灵感资产库」。'
    }
    if (/(设置页|模型设置|路由设置)/.test(text)) {
      await executeAgentToolCall('navigate_to', { section: 'settings' }, ctx)
      return '已为你打开「AI 与设置」。'
    }
  }

  return null
}
