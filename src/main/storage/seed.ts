import type {
  AISettings,
  ClientProfile,
  MindmapData,
  Project,
  StrategyDirection
} from '../../shared/types'

export function buildMindmapFromDirection(direction: StrategyDirection): MindmapData {
  const rootId = `node-root-${direction.id}`
  const insightBranchId = `node-branch-insight-${direction.id}`
  const zonesBranchId = `node-branch-zones-${direction.id}`
  const mechanicsBranchId = `node-branch-mechanics-${direction.id}`
  const viralBranchId = `node-branch-viral-${direction.id}`

  const nodes: MindmapData['nodes'] = [
    {
      id: rootId,
      parentId: null,
      category: 'root',
      title: `${direction.title}`,
      detail: `${direction.slogan} · ${direction.bigIdea}`,
      sourceDirectionId: direction.id,
      adopted: true
    },
    {
      id: insightBranchId,
      parentId: rootId,
      category: 'insight',
      title: '核心策略洞察与视觉定调',
      detail: `${direction.insight}｜视觉调性：${direction.visualDirection}`,
      sourceDirectionId: direction.id,
      adopted: true
    },
    {
      id: zonesBranchId,
      parentId: rootId,
      category: 'zone',
      title: '空间功能分区与造型',
      detail: `共规划 ${direction.spatialZones.length} 个核心分区，兼顾坪效与动线流畅度`,
      sourceDirectionId: direction.id,
      adopted: true
    },
    ...direction.spatialZones.map((zone, idx) => ({
      id: `node-zone-${direction.id}-${idx}`,
      parentId: zonesBranchId,
      category: 'zone' as const,
      title: `${zone.name} (${zone.areaRatio})`,
      detail: `${zone.purpose}｜视觉锚点：${zone.keyVisualElement}｜建议工艺：${zone.craftHint}`,
      sourceDirectionId: direction.id,
      costTag: idx === 0 ? '视觉核心占比高' : '模块化可控',
      adopted: true
    })),
    {
      id: mechanicsBranchId,
      parentId: rootId,
      category: 'mechanic',
      title: '体验动线与互动机制',
      detail: '低门槛进入 → 深度感官体验 → 领礼核销闭环',
      sourceDirectionId: direction.id,
      adopted: true
    },
    ...direction.interactionMechanics.map((m, idx) => ({
      id: `node-mech-${direction.id}-${idx}`,
      parentId: mechanicsBranchId,
      category: 'mechanic' as const,
      title: `互动机制 0${idx + 1}`,
      detail: m,
      sourceDirectionId: direction.id,
      adopted: true
    })),
    {
      id: viralBranchId,
      parentId: rootId,
      category: 'viral',
      title: '社交传播钩子 (UGC)',
      detail: '面向小红书/朋友圈的自然出片与裂变机制',
      sourceDirectionId: direction.id,
      adopted: true
    },
    ...direction.viralHooks.map((h, idx) => ({
      id: `node-viral-${direction.id}-${idx}`,
      parentId: viralBranchId,
      category: 'viral' as const,
      title: `传播钩子 0${idx + 1}`,
      detail: h,
      sourceDirectionId: direction.id,
      adopted: true
    }))
  ]

  return { nodes }
}

export function createDefaultSettings(): AISettings {
  return {
    providers: {
      'local-antigravity': {
        kind: 'local-antigravity',
        enabled: true,
        customBinaryPath: '',
        extraArgs: ''
      },
      'local-codex': {
        kind: 'local-codex',
        enabled: true,
        customBinaryPath: '',
        extraArgs: ''
      },
      'local-claude-code': {
        kind: 'local-claude-code',
        enabled: false,
        customBinaryPath: '',
        extraArgs: ''
      },
      'local-kimi-code': {
        kind: 'local-kimi-code',
        enabled: false,
        customBinaryPath: '',
        extraArgs: ''
      },
      'api-openai-compat': {
        kind: 'api-openai-compat',
        enabled: false,
        baseUrl: 'https://api.openai.com/v1',
        apiKey: '',
        defaultModel: 'gpt-6.2-sol'
      },
      'api-anthropic': {
        kind: 'api-anthropic',
        enabled: false,
        baseUrl: 'https://api.anthropic.com',
        apiKey: '',
        defaultModel: 'claude-sonnet-4.6'
      },
      'api-gemini': {
        kind: 'api-gemini',
        enabled: false,
        baseUrl: 'https://generativelanguage.googleapis.com',
        apiKey: '',
        defaultModel: 'gemini-4-pro'
      },
      'api-image': {
        kind: 'api-image',
        enabled: false,
        baseUrl: 'https://api.openai.com/v1',
        apiKey: '',
        defaultModel: 'gpt-image-2'
      },
      'builtin-demo': {
        kind: 'builtin-demo',
        enabled: true
      }
    },
    routing: {
      agent_chat: {
        capability: 'agent_chat',
        primary: 'local-antigravity',
        fallback: 'local-codex',
        modelOverride: 'gemini-4-pro',
        reasoningEffort: 'high'
      },
      brief_decode: {
        capability: 'brief_decode',
        primary: 'local-antigravity',
        fallback: 'local-codex'
      },
      strategy_research: {
        capability: 'strategy_research',
        primary: 'local-antigravity',
        fallback: 'local-codex'
      },
      creative_refine: {
        capability: 'creative_refine',
        primary: 'local-codex',
        fallback: 'local-antigravity'
      },
      visual_generate: {
        capability: 'visual_generate',
        primary: 'api-image',
        fallback: 'builtin-demo'
      },
      execution_plan: {
        capability: 'execution_plan',
        primary: 'local-codex',
        fallback: 'local-antigravity'
      }
    },
    theme: 'system',
    onboardingCompleted: false
  }
}

export function createSeedClients(): ClientProfile[] {
  const now = new Date().toISOString()
  return [
    {
      id: 'client-songjian',
      name: '松间集 SONGJIAN',
      industry: '东方香氛与生活方式',
      brandTone: ['克制东方', '松木建筑感', '松弛疗愈', '高级质感'],
      visualKeywords: ['原木肌理', '暖白宣纸光', '雾面微水泥', '苔藓深绿', '极简留白'],
      targetAudience: '24-36岁一二线城市高审美年轻白领、设计/艺术爱好者、小红书重度种草人群',
      stakeholders: [
        {
          id: 'st-1',
          name: '林蔚',
          role: '品牌市场总监',
          aestheticPref: '偏爱建筑空间感与温柔自然光，看重打卡成片率',
          coreConcern: '小红书自然笔记产出量、企微私域拉新与新品试香转化'
        },
        {
          id: 'st-2',
          name: '陈明轩',
          role: '品牌创始人',
          aestheticPref: '极度克制，反感廉价网红风与过度霓虹堆砌',
          coreConcern: '材质工艺不显廉价、快闪气质匹配品牌高端定位'
        }
      ],
      redlines: [
        '禁止使用廉价高亮塑料感亚克力、大红大紫高饱和配色',
        '严禁喊麦式促销与低端地推话术，互动必须优雅有仪式感',
        '所有木作与布艺必须符合商场 B1 级阻燃标准'
      ],
      notes: '客户对材质小样非常敏感，提案阶段最好提前标明工艺质感参考，进场前需寄送木纹/微水泥色板确认。',
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'client-aurora',
      name: '极光智行 AURORA',
      industry: '轻户外新能源出行 / 智能硬件',
      brandTone: ['轻户外科技', '都市探索', '先锋极简', '模块化实用'],
      visualKeywords: ['拉丝银铝', '冷灰混凝土', '萤火橙点缀', '科技灯带'],
      targetAudience: '25-40岁都市中产、周末露营/骑行爱好者、科技尝鲜人群',
      stakeholders: [
        {
          id: 'st-3',
          name: '周凯',
          role: '区域市场负责人',
          aestheticPref: '利落工业设计感，讨厌花哨堆砌',
          coreConcern: '华东五城巡展复用率、单站装车与搭建工时控制、留资线索成本'
        }
      ],
      redlines: [
        '避免传统3C大卖场式的巨幅易拉宝和满屏参数文字',
        '户外站必须前置考虑 6 级防风配重与雨天应急覆盖方案'
      ],
      notes: '五城巡展需要重点评估首站投入 vs 后续四站摊薄成本，提案需给出可拆装模块结构说明。',
      createdAt: now,
      updatedAt: now
    }
  ]
}

export function createSeedProjects(): Project[] {
  const now = new Date().toISOString()

  const strategies: StrategyDirection[] = [
    {
      id: 'dir-songjian-a',
      label: '方向 A · 推荐主推',
      title: '雾隐松亭 · 都市造雾感官剧场',
      positioningTag: '强建筑出片 · 沉浸五感打卡向',
      insight:
        '一二线城市年轻人在繁华商圈逛街时处于信息过载状态，真正能让他们停步并主动发小红书的不是“产品陈列架”，而是一处能瞬间切换情绪的「半透明东方建筑呼吸空间」。',
      bigIdea:
        '在静安嘉里中庭立起一座以半透宣纸亚克力与浅色实木格栅构成的「悬雾松亭」，通过微米级松木扩香雾帘与光影折影，把新品“寒山松雾”做成可步入、可听风、可带走的 10 分钟城市避世体验。',
      slogan: '步入松雾，暂别喧嚣',
      visualDirection:
        '浅胡桃木格栅 + 磨砂透光宣纸板 + 地面微水泥质感地台 + 2700K 暖光洗墙，点缀局部深苔藓真植，呈现“美术馆级”轻建筑质感。',
      toneKeywords: ['半透明格栅', '松雾光影', '东方建筑感', '美术馆级陈列'],
      budgetFitScore: 91,
      budgetFitComment:
        '主体采用标准化木作烤漆骨架 + 透光磨砂板拼接，视觉体量感强但规避了昂贵异形曲面模具，总预算可控在 30-33 万区间。',
      feasibilityNotes: [
        '中庭限高按 4.0m 设计，顶部做镂空木格栅吊顶视觉通透，满足商场消防喷淋穿透要求',
        '扩香雾帘改用静音超声波香薰雾化模块（低功耗、无地面冷凝积水风险），替代高价干冰/水雾系统',
        '全空间采用预制模块化拼装，可确保 1 个夜间通宵（22:00-07:30）完成主结构搭建'
      ],
      spatialZones: [
        {
          id: 'z-1',
          name: '外立面「松影窗棂」门头',
          areaRatio: '20%',
          purpose: '5米外视觉截流，构建半遮半露的东方窥景打卡构图',
          keyVisualElement: '3.8m 高错落浅木格栅 + 发光宣纸品牌标识 + 悬挑迎客松枝剪影',
          craftHint: '阻燃多层板贴实木科技木皮 + 雾面亚克力内嵌 LED 暖光灯带'
        },
        {
          id: 'z-2',
          name: '「听雾签」入场仪式台',
          areaRatio: '15%',
          purpose: '低门槛引流转化，扫码关注企微领取「寻香折页」与定制松木闻香签',
          keyVisualElement: '微水泥弧形前台 + 悬垂宣纸香笺墙',
          craftHint: '木作基层批刮艺术肌理漆 + 300g 特种棉纸烫凹印'
        },
        {
          id: 'z-3',
          name: '核心「雾隐松亭」感官打卡舱',
          areaRatio: '30%',
          purpose: '小红书核心爆款出片点，体验新品“寒山松雾”前中后调情绪',
          keyVisualElement: '内发光宣纸屏风 + 微雾缓释石钵装置 + 苔藓枯山水微景',
          craftHint: '钢木骨架 + 杜邦纸/宣纸夹胶磨砂板 + 静音香氛雾化器'
        },
        {
          id: 'z-4',
          name: '「闻香识木」产品沉浸长桌',
          areaRatio: '20%',
          purpose: '核心新品与经典线 1v1 深度试香，提升连带试用意愿',
          keyVisualElement: '3.2m 原木长桌 + 玻璃罩扩香钟 + 原料松针/雪松标本盒',
          craftHint: '实木贴皮台面 + 定制金属铭牌 + 高硼硅玻璃闻香罩'
        },
        {
          id: 'z-5',
          name: '「带走一缕松风」核销与快闪零售角',
          areaRatio: '15%',
          purpose: '小红书带话题打卡核销伴手礼（2ml 试用装）+ 现场满赠收银',
          keyVisualElement: '嵌入式陈列壁龛 + 现场手工盖章/火漆封缄台',
          craftHint: '模块化木作陈列柜 + 定制黄铜火漆印章道具'
        }
      ],
      interactionMechanics: [
        '【30秒入场引流】扫码加企微即领 1 枚浸润新品香调的「松木书签」与集章折页',
        '【3步五感集章】听雾（打卡舱拍照）→ 识木（长桌盲闻猜香材）→ 封香（亲手盖火漆印）',
        '【高转化核销】小红书发布带 #雾隐松风 打卡笔记即可现场核销 2ml 礼盒装，现场下单享快闪限定刻字'
      ],
      viralHooks: [
        '「宣纸剪影框景」天然自带柔光磨皮效果，手机直出高级人像大片',
        '现场亲手压制「松针火漆香卡」兼具仪式感与高颜值晒图属性，小红书笔记留存率高',
        '每日整点 3 分钟「松林起雾」微光影变化，制造中庭围观小高潮'
      ],
      isPrimary: true
    },
    {
      id: 'dir-songjian-b',
      label: '方向 B · 强转化向',
      title: '松间香铺 · 城市移动调香实验室',
      positioningTag: '强产品体验 · 深度试香与销售转化向',
      insight:
        '香氛消费的核心障碍是“线上盲买决策成本高”，如果把快闪做成一间开放式「东方木调香材档案馆」，能极大拉长顾客停留时长并直接拉动客单成交。',
      bigIdea:
        '以传统药柜与现代实验室为灵感，打造开放式「香材标本百子柜」，让用户在 BA 引导下通过 30 秒情绪测试找到专属木质香型，领取个人定制香氛处方签。',
      slogan: '每一味松木，皆有心境处方',
      visualDirection:
        '深胡桃木百子柜立面 + 拉丝古铜五金 + 暖白实验台灯 + 琥珀玻璃器皿矩阵，质感扎实偏精品店体验。',
      toneKeywords: ['香材百子柜', '东方实验室', '情绪处方签', '高客单转化'],
      budgetFitScore: 86,
      budgetFitComment:
        '百子柜抽屉结构木作精细度要求高，工期与工厂精加工费偏高，建议正面做“假抽屉装饰+局部真抽屉互动”控本。',
      feasibilityNotes: [
        '需要配置至少 3 名经过专业培训的香氛顾问（BA），人力排班成本高于打卡向方案',
        '情绪测试卡片打印耗材需提前按周末 1500 人次/日备足冗余'
      ],
      spatialZones: [
        {
          id: 'zb-1',
          name: '香材标本橱窗门头',
          areaRatio: '20%',
          purpose: '用放大版松木切面与琥珀瓶阵建立强品类识别',
          keyVisualElement: '整面发光香材标本矩阵墙',
          craftHint: '木作格栅框架 + 透明亚克力标本盒 + 背发光灯片'
        },
        {
          id: 'zb-2',
          name: '情绪闻香测试台',
          areaRatio: '35%',
          purpose: '核心互动，通过 3 题纸质/平板轻测试匹配香型',
          keyVisualElement: '开放式中岛实验长桌 + 抽屉式盲闻台',
          craftHint: '烤漆木作中岛 + 金属标签卡槽'
        },
        {
          id: 'zb-3',
          name: '百子柜处方签核销区',
          areaRatio: '25%',
          purpose: '按处方编号拉开对应抽屉领取试香小样，制造惊喜感',
          keyVisualElement: '2.8m 高东方百子柜打卡背景墙',
          craftHint: '精工木作 + 拉丝古铜拉手（局部可拉动）'
        },
        {
          id: 'zb-4',
          name: '礼盒包装与零售台',
          areaRatio: '20%',
          purpose: '促成正装购买与现场丝带/香囊加购',
          keyVisualElement: '精品零售陈列壁龛与包装操作台',
          craftHint: '阻燃烤漆柜 + 嵌入式射灯'
        }
      ],
      interactionMechanics: [
        '30秒「今日心境测试」生成专属编号，凭号去百子柜亲手拉开抽屉领香笺',
        '新品盲闻挑战，答对核心香材即赠限量松木挂饰',
        '现场购正装免费定制手写毛笔/烫金礼袋卡片'
      ],
      viralHooks: [
        '「去松间集抓一剂情绪处方」具备强话题梗，适合小红书探店标题',
        '拉开百子柜抽屉领盲盒香卡的视频拍摄节奏极佳，适合 Reels/抖音/小红书短视频'
      ],
      isPrimary: false
    },
    {
      id: 'dir-songjian-c',
      label: '方向 C · 轻量高复用向',
      title: '一木一境 · 模块化森系快闪展亭',
      positioningTag: '高性价比 · 可直接复用于后续巡展',
      insight:
        '如果客户下半年还有成都/杭州同主题落地计划，本次静安嘉里可以按「标准铝型材+快装实木板模块」设计，首站视觉不打折，后续换城市可直接节省 40% 制作费。',
      bigIdea:
        '用 6 组标准化可拼装的「东方窗框画廊模块」围合出开放式松林游廊，每组画框承载一个新品香调故事，拆装后可整体装入 1 辆 7.6 米厢货直发下一城。',
      slogan: '框景见松，步移香换',
      visualDirection:
        '超薄铝型材灯箱结构 + 磁吸替换木纹饰面板 + 极简画廊式布光，干净利落且复用率极高。',
      toneKeywords: ['画廊窗框', '模块化快装', '多城复用', '极简轻盈'],
      budgetFitScore: 96,
      budgetFitComment:
        '预算最宽裕（24-27 万即可高标准落地），可把省下的 5 万预算投入小红书 KOC 探店投放放大声量。',
      feasibilityNotes: [
        '单夜进场仅需 5 小时即可完成拼接与灯光调试，大幅降低夜间超时人工费',
        '造型偏规整简约，需靠高品质植物花艺与灯光层次弥补雕塑感不足'
      ],
      spatialZones: [
        {
          id: 'zc-1',
          name: '6 联东方窗框游廊',
          areaRatio: '45%',
          purpose: '通透开放式动线，四面可入不挑商场铺位形状',
          keyVisualElement: '高低错落 6 组磁吸灯箱画框',
          craftHint: '模块化铝合金型材 + UV软膜灯箱 + 磁吸木皮边框'
        },
        {
          id: 'zc-2',
          name: '中心岛台试香与打卡石座',
          areaRatio: '35%',
          purpose: '集试香、休憩与拍照于一体的中心视觉锚点',
          keyVisualElement: '玻璃钢仿天然石材雕塑座 + 中心松树置景',
          craftHint: '成品艺术玻璃钢烤漆 + 仿真/保鲜苔藓松枝'
        },
        {
          id: 'zc-3',
          name: '轻量化领礼与收银台',
          areaRatio: '20%',
          purpose: '快进快出核销派样，支持一人值守',
          keyVisualElement: '可折叠便携吧台 + 亚克力试香托盘',
          craftHint: '模块化烤漆木箱（底部带隐藏储物）'
        }
      ],
      interactionMechanics: [
        '游廊 6 框逐帧试闻新品前中后调，扫对应画框二维码解锁香调故事音频',
        '中心松石座打卡发小红书，即时领取新品 2ml 试用装',
        '留资抽正装盲盒，同步沉淀企微标签'
      ],
      viralHooks: [
        '极简画廊框景构图干净高级，适合搭配大面积留白出片',
        '省下的搭建预算可直接撬动 30-50 位本地高颜值 KOC 首周集中种草'
      ],
      isPrimary: false
    }
  ]

  const primaryDir = strategies[0]

  const project1: Project = {
    id: 'proj-songjian-popup',
    slug: 'songjian-jingan-popup',
    clientId: 'client-songjian',
    name: '雾隐松风 · 静安嘉里秋季新品快闪',
    eventType: 'popup',
    stage: 'strategy',
    city: '上海 · 静安嘉里中心南区中庭',
    targetDate: '2027-01-15',
    budgetMin: 280000,
    budgetMax: 350000,
    venueType: '高端商圈室内中庭（限高 4.0m）',
    venueAreaSqm: 45,
    brief: {
      rawText: `【客户微信原始 Brief 整理】
品牌：松间集 SONGJIAN（东方木质香氛）
项目：秋季新品「寒山松雾」上市线下快闪店
地点：上海静安嘉里中心南区 B1/1F 中庭（预计 45㎡，约 9m×5m）
档期：拟定 2027 年 1 月中旬，展期 10 天（含 2 个周末）
预算：全包 28-35 万（含设计、搭建、基础物料、现场互动道具、进撤场运输与报馆，不含场地租金与 KOL 投放）
目标：
1. 打造高审美、有东方建筑松弛感的打卡空间，小红书自然笔记 800+ 篇
2. 新品试香深度体验，带动企微私域新增 3000+ 人，并配合现场快闪零售
要求：延续品牌克制高级感，不要廉价网红风；希望能看到 2-3 个不同方向的概念提案，最好顺便给个初步预算拆解看钱怎么花。`,
      attachments: [],
      decoded: {
        summary:
          '松间集秋季新品「寒山松雾」上海核心高端商圈 45㎡ 室内中庭快闪（展期 10 天），在 28-35 万制作全包预算内，平衡“小红书高出片率打卡”与“企微拉新 + 新品试香转化”双重目标。',
        businessGoals: [
          '打响秋季核心新品「寒山松雾」线下首秀声量，强化“克制东方木质香”心智',
          '实现公域客流向品牌企微私域的高效沉淀（目标新增 3000+）',
          '通过沉浸式试香与现场礼赠机制撬动快闪店直接销售转化'
        ],
        kpis: [
          '小红书自然打卡笔记 ≥ 800 篇',
          '企微私域新增好友 ≥ 3,000 人（日均 300 人）',
          '周末高峰期单日体验吞吐量 ≥ 500 人次且无严重拥堵'
        ],
        audienceProfile:
          '24-36 岁上海静安商圈白领、高审美生活方式人群、香氛爱好者及小红书探店用户。',
        coreSellingPoints: [
          '新品「寒山松雾」冷冽松针与暖木尾调的层次感',
          '东方建筑空间美学与都市情绪疗愈价值'
        ],
        mandatories: [
          '必须包含新品核心试香体验区、强视觉打卡点、企微拉新/核销机制及零售陈列位',
          '需提供 2-3 套差异化创意方向并附初步预算分配框架',
          '全包预算严控在 28-35 万以内（不含场租及 KOL 费）'
        ],
        constraints: [
          '静安嘉里室内中庭 45㎡（9m×5m），限高约 4.0m，需符合商场 B1 级阻燃与消防喷淋穿透要求',
          '仅允许夜间非营业时段进撤场，施工时间紧迫',
          '品牌红线：绝对禁止廉价塑料感、低俗促销感与过度霓虹堆砌'
        ],
        implicitNeeds: [
          '45㎡ 空间既要“大气出片”又要“塞下打卡+试香+领礼+零售+储物”，对空间坪效和隐蔽储物设计要求极高',
          '创始人看重材质真实质感，需在有限预算内用对性价比工艺（如科技木皮+宣纸磨砂透光板）而非纯堆实木',
          '展期跨两个周末共 10 天，需考虑香氛耗材补给与高频接触面的防污耐损维护'
        ],
        missingGaps: [
          '尚未确认该场地后续是否计划复用到其他城市巡展（决定主体结构是否需做模块化拆装）',
          '暂未明确现场 BA 兼职人员与收银 POS 系统是由客户自备还是包含在本次 35 万预算内',
          '未明确新品伴手礼（2ml 小样）由品牌仓直发还是需我们承接外包装定制印刷'
        ]
      },
      alignmentQuestions: [
        {
          id: 'aq-1',
          category: '复用与结构策略',
          question: '这套快闪装置在静安嘉里撤场后，未来 6 个月是否有去其他城市复用的计划？',
          rationale: '若需要巡展复用，主体需优先采用模块化铝型材+卡扣结构，单站造型与首站预算配比会明显不同。',
          selectionMode: 'single',
          suggestedOptions: ['仅上海单站，全力追求空间造型与出片效果', '计划复用 2-3 城，需兼顾模块化拆装', '暂不确定，建议保留一个高复用备选方向'],
          selectedOptions: ['暂不确定，建议保留一个高复用备选方向'],
          customAnswer: '主推方案优先保证静安嘉里视觉惊艳，但可以给客户留一套高复用方向 C 作为加分思考。',
          status: 'answered'
        },
        {
          id: 'aq-2',
          category: '预算边界确认',
          question: '35 万预算上限内，是否需要包含 10 天的现场兼职执行/香氛 BA 人力费用？',
          rationale: '10 天 × 3-4 名高素质 BA 人力费约 2.5-3.5 万，会直接挤占空间搭建与互动制作预算。',
          selectionMode: 'single',
          suggestedOptions: ['品牌自派门店 BA，预算全用于空间与物料', '需包含 2 名现场核销兼职人力（约 1.5 万）', '需待向客户确认'],
          selectedOptions: ['品牌自派门店 BA，预算全用于空间与物料'],
          customAnswer: '林总微信里提过门店会调配资深 BA 驻场，我们只含进撤场督导与日常巡检。',
          status: 'answered'
        },
        {
          id: 'aq-3',
          category: '互动与核销门槛',
          question: '企微拉新 3000 人与小红书 800 篇笔记，更倾向搭配哪些激励机制？',
          rationale: '单一动作门槛太高会劝退路人，拆成“加企微领香签（低门槛）+ 发笔记领 2ml 小样（高价值）”通常转化率最高。',
          selectionMode: 'multiple',
          suggestedOptions: ['双阶梯激励（企微领香签 + 小红书领小样）', '仅聚焦小红书发帖领礼，保证内容产出', '加入现场手作仪式提升停留时长'],
          selectedOptions: ['双阶梯激励（企微领香签 + 小红书领小样）', '加入现场手作仪式提升停留时长'],
          customAnswer: '',
          status: 'answered'
        },
        {
          id: 'aq-4',
          category: '物业与场地红线',
          question: '静安嘉里中庭点位是否允许使用低功率静音雾化香氛装置？',
          rationale: '部分高端商场对明火/烟雾/水雾极度敏感，需提前确认超声波微雾是否触发烟感。',
          selectionMode: 'single',
          suggestedOptions: ['仅允许干式冷扩香机，禁止可见水雾', '允许微米级局域冷雾（不触发烟感）', '待向商场物业确认（提案同步备 Plan B）'],
          selectedOptions: ['待向商场物业确认（提案同步备 Plan B）'],
          customAnswer: '提案里先保留微雾氛围感，同时注明可无缝替换为干式冷扩香 + 纱幔光影 Plan B。',
          status: 'ask_client'
        }
      ],
      privateNotes:
        '客户老板陈总刚去京都看了隈研吾展，很喜欢木格栅与半透光宣纸材质；同时市场总监林蔚很怕提案显得“太清高导致没人进店拍照”，所以方案必须在高级建筑感里埋入极易上手的拍照机位。',
      isAligned: true,
      alignedAt: now
    },
    strategies,
    mindmap: buildMindmapFromDirection(primaryDir),
    references: [
      {
        id: 'ref-1',
        type: 'case_study',
        title: 'Aesop「静谧之境」城市限时空间 · 透光格栅与建筑感',
        sourceName: 'ArchDaily / 商业空间案例库',
        sourceUrl: 'https://www.archdaily.com',
        imageUrl: '',
        localAssetUrl: '',
        localImagePath: '',
        category: 'spatial',
        highlights: [
          '利用半透明磨砂板与竖向木格栅弱化商场嘈杂背景，40㎡ 做出美术馆纵深感',
          '暖色洗墙灯带藏于格栅内侧，人物站在框景内自带均匀柔光，极易出片'
        ],
        tags: ['东方极简', '木格栅', '透光建筑感', '45㎡参考'],
        linkedZone: '外立面「松影窗棂」门头',
        isStarred: true,
        accentGradient: 'from-stone-700 via-amber-900/70 to-emerald-950'
      },
      {
        id: 'ref-2',
        type: 'visual_ref',
        title: '观夏 / 闻献快闪动线参考 · 单向寻香折页 + 火漆封香仪式',
        sourceName: '数英 Digitaling · 线下快闪合集',
        sourceUrl: 'https://www.digitaling.com',
        imageUrl: '',
        localAssetUrl: '',
        localImagePath: '',
        category: 'interaction',
        highlights: [
          '将“闻香试纸”升级为可挂包包/夹书本的特种棉纸香卡，用户留存率提升 3 倍',
          '亲手盖章/压火漆动作耗时控制在 25 秒内，既具仪式感又不造成周末排长队'
        ],
        tags: ['香氛互动', '高颜值留存物', '核销转化'],
        linkedZone: '「带走一缕松风」核销与快闪零售角',
        isStarred: true,
        accentGradient: 'from-emerald-900 via-teal-800/70 to-stone-800'
      },
      {
        id: 'ref-3',
        type: 'visual_ref',
        title: '隈研吾风格「宣纸夹胶光墙 + 枯山水苔藓微景」灯光材质拆解',
        sourceName: 'Behance · Retail Pop-up Architecture',
        sourceUrl: 'https://www.behance.net',
        imageUrl: '',
        localAssetUrl: '',
        localImagePath: '',
        category: 'lighting',
        highlights: [
          '采用 2700K-3000K 高显指暖白 LED（Ra≥95），避免拍照脸部发青发灰',
          '夹胶宣纸亚克力兼顾防火 B1 级与防刮花特性，比真纸耐脏适合 10 天商场展期'
        ],
        tags: ['灯光色温', '阻燃宣纸板', '质感控本'],
        linkedZone: '核心「雾隐松亭」感官打卡舱',
        isStarred: true,
        accentGradient: 'from-amber-800/80 via-stone-600 to-zinc-900'
      },
      {
        id: 'ref-4',
        type: 'case_study',
        title: '商场中庭 45㎡ 开放式回字动线与隐蔽储物空间排布样板',
        sourceName: '线下活动搭建实战库',
        sourceUrl: 'https://www.pinterest.com',
        imageUrl: '',
        localAssetUrl: '',
        localImagePath: '',
        category: 'facade',
        highlights: [
          '把 2.5㎡ 储物间藏在主背板后侧弧形柱体内，彻底隐藏试香小样纸箱与配电箱',
          '四周半通透开窗设计满足高端商场“不遮挡周边商铺视线”的物业硬性规定'
        ],
        tags: ['坪效动线', '隐蔽储物', '物业合规'],
        linkedZone: '「闻香识木」产品沉浸长桌',
        isStarred: false,
        accentGradient: 'from-slate-800 via-stone-700 to-amber-900/60'
      }
    ],
    deckSlides: [
      {
        id: 'slide-1',
        orderIndex: 0,
        slideType: '封面页',
        title: '雾隐松风 · 松间集秋季新品「寒山松雾」感官快闪提案',
        subtitle: '上海静安嘉里中心 45㎡ 限时建筑体验空间 | 2027.01',
        keyMessage: '在最喧嚣的静安商圈中庭，造一座能听见松风的半透明东方呼吸亭。',
        bullets: [
          '项目背景：秋季核心木质香「寒山松雾」线下首发',
          '场地与档期：静安嘉里中心 45㎡ · 展期 10 天',
          '提案目标：以空间美学撬动小红书 800+ 自然打卡与 3000+ 企微留资'
        ],
        layoutHint: '全屏极简留白 + 宣纸松影主视觉氛围图 + 左下角细宋体标题',
        visualNotes: '低饱和度松绿与暖米白主色调，突出建筑光影透视感。',
        speakerNotes: '开场直接切入情绪共鸣：我们不想在静安嘉里再摆一个普通的香氛货架，而是想帮松间集造一处路过的人会下意识放慢脚步的空间。',
        referenceIds: ['ref-1']
      },
      {
        id: 'slide-2',
        orderIndex: 1,
        slideType: 'Brief 解读与核心洞察',
        title: '挑战拆解：45㎡ 如何同时满足“高级克制”与“爆款引流”？',
        subtitle: '客户目标、人群情绪与商场物理约束的三维平衡',
        keyMessage: '克制不等于冷淡——用“窥景构图 + 低门槛仪式感”破局高审美人群的打卡心理。',
        bullets: [
          '人群洞察：静安商圈白领对硬广免疫，但对“光影出片 + 10 分钟情绪避世”零抵抗力',
          '空间挑战：45㎡ 需集成打卡、深度试香、核销领礼、零售及隐蔽储物五大功能',
          '转化关键：双阶梯激励（加企微领香签 → 发小红书领 2ml 礼盒装）兼顾量与质'
        ],
        layoutHint: '三栏策略卡片（人群洞察 / 空间解法 / 转化漏斗）',
        visualNotes: '配简洁的客流转化漏斗图示，标注 3000 企微与 800 笔记目标拆解路径。',
        speakerNotes: '向林总和陈总展示我们完全吃透了两个核心诉求：既守住品牌调性不掉价，也算清楚了拉新和笔记KPI怎么落地。',
        referenceIds: ['ref-4']
      },
      {
        id: 'slide-3',
        orderIndex: 2,
        slideType: '多方向策略总览',
        title: '三大创意方向纵览：建筑剧场 vs 调香实验室 vs 巡展画廊',
        subtitle: '主推「方向 A：雾隐松亭」，同步储备强转化与多城高复用备选思路',
        keyMessage: '方向 A 在“小红书出片率、东方建筑高级感、32万预算性价比”三者间达到最优解。',
        bullets: [
          '方向 A · 雾隐松亭（主推）：半透木格栅+松雾打卡舱，最强话题与出片力（约 31-33 万）',
          '方向 B · 松间香铺：百子柜情绪处方签，深度试香转化强，依赖资深 BA 人力（约 33-35 万）',
          '方向 C · 一木一境：6联模块化灯箱画廊，预算最省且支持多城巡展复用（约 25-27 万）'
        ],
        layoutHint: '三列对比矩阵卡片 + 底部预算/出片/复用雷达评分条',
        visualNotes: '方向 A 加深边框高亮，底部附带快速决策建议。',
        speakerNotes: '先给客户看全局选择权，再自然聚焦到我们最推荐的方向 A 深入展开。',
        referenceIds: []
      },
      {
        id: 'slide-4',
        orderIndex: 3,
        slideType: '主推方案 Big Idea',
        title: '核心创意：雾隐松亭 · 步入松雾，暂别喧嚣',
        subtitle: '将「寒山松雾」的气味层次转译为可步入的建筑空间叙事',
        keyMessage: '用 3.8m 半透木格栅与宣纸柔光屏风，把新品前/中/后调做成步移景异的 5 重感官动线。',
        bullets: [
          '视觉记忆点：错落浅胡桃木窗棂 + 暖光宣纸内透光 + 苔藓松枝枯山水',
          '嗅觉记忆点：静音冷雾扩香（配干式扩香 Plan B），每整点触发 3 分钟光雾呼吸节奏',
          '触觉记忆点：特种棉纸香笺 + 手工松针火漆封缄，把空间记忆带回家'
        ],
        layoutHint: '左文右图（大视觉概念 Moodboard 拼贴 + 右侧五感关键词矩阵）',
        visualNotes: '关联 Aesop 透光格栅案例与宣纸夹胶光墙材质参考。',
        speakerNotes: '强调材质上的克制与实用平衡：宣纸夹胶亚克力既满足陈总对东方温润感的要求，又符合静安嘉里 B1 阻燃和 10 天防污标准。',
        referenceIds: ['ref-1', 'ref-3']
      },
      {
        id: 'slide-5',
        orderIndex: 4,
        slideType: '空间分区与动线规划',
        title: '45㎡ 黄金坪效：五大功能分区与防拥堵半环绕动线',
        subtitle: '9m × 5m 平面排布 · 兼顾四面通透物业规范与 2.5㎡ 隐蔽储物',
        keyMessage: '入口截流不堵主通道，把排队自然引导至外立面窗景旁，转化动线顺滑无断点。',
        bullets: [
          'Zone 1 窗棂门头（20%）：5米外吸睛框景机位，四面开窗不遮挡相邻店铺',
          'Zone 2 听雾签入口（15%）：扫码加企微领寻香折页与松木闻香签',
          'Zone 3 雾隐打卡舱（30%）：核心小红书出片点 + 整点松雾光影',
          'Zone 4 沉浸试香长桌（20%）+ Zone 5 火漆核销与零售角（15%）+ 后置隐蔽储物柱'
        ],
        layoutHint: '左侧平面分区示意图占位 + 右侧 5 区功能与材质工艺清单',
        visualNotes: '用箭头标注单向体验路径与周末大客流排队缓冲带。',
        speakerNotes: '主动展示我们考虑到了物业最头疼的排队与视线遮挡问题，建立专业信任感。',
        referenceIds: ['ref-4']
      },
      {
        id: 'slide-6',
        orderIndex: 5,
        slideType: '互动玩法与传播闭环',
        title: '从路过到种草：3 分钟低门槛五感集章与 UGC 裂变',
        subtitle: '企微 3000+ 与小红书 800+ 笔记的精细化运营抓手',
        keyMessage: '把单次互动控制在 3 分钟内，用“高颜值实体香卡 + 2ml 礼盒核销”驱动自然分享。',
        bullets: [
          'Step 1 扫码入亭（30s）：加企微领浸香松木书签，零门槛完成私域沉淀',
          'Step 2 打卡识木（90s）：打卡舱柔光框景拍照 + 长桌盲闻猜香材集章',
          'Step 3 封香核销（60s）：带 #雾隐松风 发小红书即领 2ml 礼盒装，并亲手压松针火漆印',
          '延伸转化：现场购正装赠快闪限定瓶身刻字，提升当场连带率'
        ],
        layoutHint: '四步横向时间轴流程图 + 底部高颜值伴手礼实物参考位',
        visualNotes: '展示特种棉纸香笺与黄铜火漆印章视觉参考。',
        speakerNotes: '说明每一步的耗时测算，证明周末日均 500+ 人次完全扛得住。',
        referenceIds: ['ref-2']
      },
      {
        id: 'slide-7',
        orderIndex: 6,
        slideType: '材质工艺与落地排雷',
        title: 'AE 执行保障：高质感控本工艺清单 & 商场物业风险预案',
        subtitle: '不止好看，更确保 1 个通宵顺利进场、零整改通过验收',
        keyMessage: '用预制模块化拼装 + 阻燃合规材料 + 静音扩香 Plan B，提前封堵三大现场隐患。',
        bullets: [
          '材质控本：实木科技木皮 + B1 阻燃宣纸夹胶亚克力 + 艺术微水泥漆，质感对标实木但成本降 35%',
          '物业风控：4.0m 限高镂空顶设计不挡喷淋；烟感敏感区可无缝切换干式冷扩香 Plan B',
          '工期管控：提前 14 天锁定色板打样与商场报馆审图，工厂预搭建验收后再拆运进场'
        ],
        layoutHint: '左栏「材质工艺对比卡」+ 右栏「物业/安全风险排雷矩阵」',
        visualNotes: '附上材质样板示意图与夜间 22:00-07:30 施工甘特切片。',
        speakerNotes: '这一页正是客策一体 AE 的核心专业背书——让客户放心我们不只是画大饼。',
        referenceIds: ['ref-3']
      },
      {
        id: 'slide-8',
        orderIndex: 7,
        slideType: '初步预算与倒排框架',
        title: '初步预算框架（30.2-33.8 万）与 30 天关键倒排里程碑',
        subtitle: '严守 35 万红线，重点预算向“门头视觉与打卡舱质感”倾斜',
        keyMessage: '空间制作与灯光占 58% 保障第一眼高级感，预留 8% 弹性空间应对报馆与微调。',
        bullets: [
          '空间结构与精工美陈搭建：15.8 - 17.5 万（占比约 52%）',
          '高显指灯光音响与微雾扩香装置：3.2 - 3.8 万',
          '创意设计、平面物料印刷与火漆互动道具：4.6 - 5.2 万',
          '运输、夜间进撤场搭建、报馆保险及管理费：6.6 - 7.3 万',
          '关键节点：D-28 方向定稿 → D-18 报馆审图 → D-12 材质打样确认 → D-2 工厂预搭 → D-1 夜间进场'
        ],
        layoutHint: '左侧预算占比条形图 + 右侧 5 个核心里程碑节点',
        visualNotes: '清晰标注“不含场租、门店 BA 及 KOL 费用”的预算边界。',
        speakerNotes: '最后收口直接推进下一步行动：如果今天确认方向 A，我们本周五出平面分区深化与首批材质小样。',
        referenceIds: []
      }
    ],
    execution: {
      summaryNotes:
        '已基于主推方案「方向 A · 雾隐松亭」自动拆解初始点位物料、分项估算报价与 30 天倒排框架。估算总价区间 30.2 万 ~ 33.8 万，稳妥落在客户 28-35 万预算红线内。',
      generatedFromDirectionId: 'dir-songjian-a',
      updatedAt: now,
      materials: [
        {
          id: 'mat-1',
          zoneName: '外立面「松影窗棂」门头',
          itemName: '错落浅木格栅主体框架与迎客松造型',
          category: '主体结构',
          dimensions: '9000×3800×400mm（镂空顶）',
          craftSpec: '阻燃多层板贴科技胡桃木皮 + 内部钢架加固 + B1阻燃涂层',
          quantity: 1,
          unit: '套',
          reusable: false,
          leadTimeDays: 10,
          estimatedUnitPrice: 68000,
          notes: '需提供工厂 B1 阻燃检测报告供静安嘉里报馆'
        },
        {
          id: 'mat-2',
          zoneName: '外立面「松影窗棂」门头',
          itemName: '宣纸透光发光品牌 LOGO 标识牌',
          category: '标识发光',
          dimensions: '1800×450mm',
          craftSpec: '雾面夹胶宣纸亚克力 + 精工拉丝古铜字 + 2700K LED',
          quantity: 2,
          unit: '组',
          reusable: true,
          leadTimeDays: 7,
          estimatedUnitPrice: 6500,
          notes: '双面可见，撤场后可回收至门店使用'
        },
        {
          id: 'mat-3',
          zoneName: '核心「雾隐松亭」感官打卡舱',
          itemName: '半透明宣纸柔光屏风围合与地台',
          category: '主体结构',
          dimensions: '3600×3600×3200mm',
          craftSpec: '钢木骨架 + 宣纸夹胶磨砂板 + 艺术微水泥漆地台（含防滑收边）',
          quantity: 1,
          unit: '套',
          reusable: false,
          leadTimeDays: 10,
          estimatedUnitPrice: 56000,
          notes: '内嵌隐藏灯槽，保证手机直出人像柔光效果'
        },
        {
          id: 'mat-4',
          zoneName: '核心「雾隐松亭」感官打卡舱',
          itemName: '微雾缓释石钵装置 + 枯山水苔藓微景',
          category: '氛围置景',
          dimensions: '1600×1200×850mm',
          craftSpec: '玻璃钢仿石肌理雕塑 + 静音超声波香氛雾化器 + 保鲜苔藓真植',
          quantity: 1,
          unit: '组',
          reusable: true,
          leadTimeDays: 8,
          estimatedUnitPrice: 14500,
          notes: '备选 Plan B：同步配 1 台隐藏式干式冷扩香机'
        },
        {
          id: 'mat-5',
          zoneName: '「闻香识木」产品沉浸长桌',
          itemName: '3.2m 原木质感试香中岛长桌与标本展示架',
          category: '展具陈列',
          dimensions: '3200×900×880mm',
          craftSpec: '阻燃木作贴胡桃木皮 + 高硼硅玻璃闻香钟×12 + 金属香调铭牌',
          quantity: 1,
          unit: '套',
          reusable: true,
          leadTimeDays: 9,
          estimatedUnitPrice: 24000,
          notes: '台面底部内置上锁补货抽屉'
        },
        {
          id: 'mat-6',
          zoneName: '「听雾签」入场台 & 零售核销角',
          itemName: '弧形接待台 + 零售陈列壁龛 + 隐蔽储物柱',
          category: '展具陈列',
          dimensions: '组合 2.5㎡ 储物 + 2组柜体',
          craftSpec: '艺术微水泥肌理漆 + 嵌入式暖光层板灯 + 隐蔽门锁',
          quantity: 1,
          unit: '套',
          reusable: false,
          leadTimeDays: 9,
          estimatedUnitPrice: 26000,
          notes: '内藏配电箱与 10 天小样备货空间'
        },
        {
          id: 'mat-7',
          zoneName: '「带走一缕松风」核销区',
          itemName: '特种棉纸寻香折页、松木闻香签与黄铜火漆套组',
          category: '平面印刷与互动道具',
          dimensions: '折页 120×210mm / 书签 45×130mm',
          craftSpec: '350g 特种棉纸烫凹印 + 定制黄铜火漆章×6 + 环保松绿蜡粒',
          quantity: 4500,
          unit: '份',
          reusable: false,
          leadTimeDays: 6,
          estimatedUnitPrice: 4.5,
          notes: '按 3000 企微目标预留 50% 冗余，提前 5 天打样确认纸张吸香性'
        }
      ],
      budgetItems: [
        {
          id: 'bud-1',
          category: '创意与空间3D/平面设计',
          name: '空间3D效果图深化、施工图及全套平面延展设计',
          spec: '含报馆用结构/电气施工图、打样跟色',
          quantity: 1,
          unit: '项',
          unitPriceMin: 24000,
          unitPriceMax: 28000,
          priority: 'must',
          notes: '报馆施工图需加盖资质章'
        },
        {
          id: 'bud-2',
          category: '空间主体结构与美陈搭建',
          name: '45㎡ 雾隐松亭主体木作、格栅、宣纸屏风、地台与陈列展具制作',
          spec: 'B1级阻燃材质，含工厂预搭建验收',
          quantity: 1,
          unit: '项',
          unitPriceMin: 158000,
          unitPriceMax: 175000,
          priority: 'must',
          notes: '核心视觉投入，占总预算约 52%'
        },
        {
          id: 'bud-3',
          category: '灯光与基础AV音响',
          name: '高显指（Ra≥95）暖白洗墙灯带、轨射灯、配电箱与环境音效',
          spec: '含 10 天租期、整点光雾联动调光控台',
          quantity: 1,
          unit: '项',
          unitPriceMin: 22000,
          unitPriceMax: 26000,
          priority: 'must',
          notes: '确保小红书直出人像肤色通透'
        },
        {
          id: 'bud-4',
          category: '互动装置/道具与花艺置景',
          name: '微雾石钵扩香装置、干式扩香备选、苔藓真植花艺及火漆道具',
          spec: '含 10 天植物鲜活养护更换',
          quantity: 1,
          unit: '项',
          unitPriceMin: 20000,
          unitPriceMax: 24000,
          priority: 'must',
          notes: '第 5 天安排一次保鲜/鲜切松枝补换'
        },
        {
          id: 'bud-5',
          category: '平面物料与印刷品',
          name: '寻香折页、松木闻香签、礼袋卡片及现场导视牌制作',
          spec: '4500份印刷品 + 亚克力/金属导视',
          quantity: 1,
          unit: '项',
          unitPriceMin: 21000,
          unitPriceMax: 24000,
          priority: 'must',
          notes: '不含 2ml 香水小样本品（品牌直供）'
        },
        {
          id: 'bud-6',
          category: '运输、夜间进撤场人工与督导',
          name: '往返厢货运输、夜间通宵搭建/撤场施工人力与10天巡检维护',
          spec: '上海同城专车 + 夜间加急人工系数',
          quantity: 1,
          unit: '项',
          unitPriceMin: 28000,
          unitPriceMax: 32000,
          priority: 'must',
          notes: '严格匹配商场 22:00-07:30 施工窗口'
        },
        {
          id: 'bud-7',
          category: '商场报馆、保险与不可预见费',
          name: '商场施工管理费、电费接驳、公众责任险、项目管理费与税费预估',
          spec: '含 6% 专票及 5% 现场应急弹性',
          quantity: 1,
          unit: '项',
          unitPriceMin: 29000,
          unitPriceMax: 34000,
          priority: 'recommended',
          notes: '待拿到静安嘉里正式物业收费标准后精准核对'
        }
      ],
      milestones: [
        {
          id: 'ms-1',
          phase: '前期策略定稿',
          title: '客户确认主推方向 A 及初步预算框架',
          daysBeforeEvent: 30,
          ownerRole: 'AE（客策负责）',
          deliverable: '已签字/邮件确认的 Contact Report 与方向定稿',
          riskWarning: '若定稿延期超过 3 天，将直接压缩商场报馆审图窗口'
        },
        {
          id: 'ms-2',
          phase: '深化设计与踏勘',
          title: '静安嘉里复尺踏勘 + 3D 渲染深化 + 材质色板寄送确认',
          daysBeforeEvent: 22,
          ownerRole: 'AE + 3D 设计师',
          deliverable: '终版 3D 效果图、科技木皮/宣纸板/微水泥实体样板',
          riskWarning: '务必让创始人陈总亲眼看过材质小样后再下料'
        },
        {
          id: 'ms-3',
          phase: '报馆与审批',
          title: '提交商场物业全套报馆审图资料（施工图/电路/B1阻燃证明/保险）',
          daysBeforeEvent: 16,
          ownerRole: 'AE + 搭建工厂',
          deliverable: '物业审核回执与施工通行证办理清单',
          riskWarning: '提前书面确认微雾扩香是否允许，必要时即刻启用干式扩香 Plan B'
        },
        {
          id: 'ms-4',
          phase: '制作与打样',
          title: '平面物料打样签色 + 工厂主体制作中期巡检',
          daysBeforeEvent: 9,
          ownerRole: 'AE + 平面设计',
          deliverable: '特种棉纸折页打样签字、工厂木作半成品验收照',
          riskWarning: '核对 2ml 香水小样到仓物流单号'
        },
        {
          id: 'ms-5',
          phase: '预搭与进场',
          title: '工厂 1:1 预搭建验收 → 夜间 22:00 进场搭建与灯光联调',
          daysBeforeEvent: 2,
          ownerRole: 'AE + 搭建总控',
          deliverable: '现场安全验收单、亮灯效果确认、扩香与音乐测试完毕',
          riskWarning: '预留至少 2 小时做精细保洁与陈列摆场，确保早 10 点准时开市'
        },
        {
          id: 'ms-6',
          phase: '运营与撤场复盘',
          title: '首日高峰盯场 + 第5天植物补换 + 展期结束夜间撤场复盘',
          daysBeforeEvent: 0,
          ownerRole: 'AE + 品牌 BA',
          deliverable: '现场精选摄影素材、企微/小红书数据复盘与最终结算单',
          riskWarning: '提前预约撤场物业验收退还施工押金'
        }
      ]
    },
    createdAt: now,
    updatedAt: now
  }

  const project2: Project = {
    id: 'proj-aurora-roadshow',
    slug: 'aurora-east-china-roadshow',
    clientId: 'client-aurora',
    name: '极光智行 · 2027 华东五城轻户外巡展',
    eventType: 'roadshow',
    stage: 'brief',
    city: '杭州 / 苏州 / 南京 / 宁波 / 合肥',
    targetDate: '2027-03-20',
    budgetMin: 650000,
    budgetMax: 800000,
    venueType: '商圈中庭与户外广场混合（约 80㎡）',
    venueAreaSqm: 80,
    brief: {
      rawText: `客户：极光智行 AURORA
需求：明年春季做一波华东五城巡展（杭州、苏州、南京、宁波、合肥，每站 3 天周五到周日），主推新款折叠电助力轻户外单车。
场地：部分城市在万象城/龙湖室内中庭，部分城市在户外潮玩广场，面积约 80㎡。
预算：五站制作、物流、搭建、互动道具合计 65-80 万（不含场地租金）。
目标：让年轻人现场短距离试骑体验 + 扫码留资预约试驾 + 营造都市轻户外潮流感。
要求：一定要耐造、方便跨城拆装运输，不能第 3 站就散架掉漆。先帮我拆解一下 Brief 看看还有哪些关键信息要先问客户。`,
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

  return [project1, project2]
}
