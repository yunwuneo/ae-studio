import modelsCatalogJson from './models.json'
import type {
  AICapability,
  AIProviderKind,
  EventType,
  ProviderModelOption,
  ReasoningEffort
} from './types'

export interface EventDomainPreset {
  type: EventType
  label: string
  shortLabel: string
  tagline: string
  coreFocus: string[]
  criticalRisks: string[]
  typicalZones: string[]
  budgetCategories: string[]
  promptGuidelines: string
}

export const EVENT_DOMAIN_PRESETS: Record<EventType, EventDomainPreset> = {
  popup: {
    type: 'popup',
    label: '快闪空间 / Pop-up',
    shortLabel: '快闪 Pop-up',
    tagline: '商圈高坪效打卡引流 · 社交裂变 · 沉浸式品牌体验与转化闭环',
    coreFocus: [
      '外立面/门头 5 米外强吸睛与打卡构图（小红书出片率）',
      '单向或半环绕防拥堵体验动线（入口→打卡→产品试用→互动领礼→零售/留资）',
      '社媒分享驱动机制（低门槛 UGC 触发 + 高颜值伴手礼核销）',
      '商圈物业合规（夜间 22:00-08:00 进撤场、B1 级阻燃材质、限高与用电负载）'
    ],
    criticalRisks: [
      '商场物业审批周期通常需 7-14 天，含消防/阻燃检测报告与结构图',
      '周末高峰期互动环节耗时过长会导致排队外溢、触发物业整改',
      '异形定制材质打样周期长，易挤压现场调试时间'
    ],
    typicalZones: [
      '外立面吸睛门头与视觉装置',
      '签到领任务卡/打卡启动区',
      '核心主题打卡拍照区（Hero Spot）',
      '产品沉浸试用/体验区',
      '互动核销与礼赠/快闪零售区'
    ],
    budgetCategories: [
      '创意与空间3D/平面设计',
      '空间主体结构与美陈搭建',
      '灯光与基础AV音响',
      '互动装置/道具与小程序核销',
      '平面物料与印刷品（礼品袋/打卡册）',
      '运输、夜间进撤场人工与现场督导',
      '商场报馆、保险与电费杂项'
    ],
    promptGuidelines:
      '聚焦线下快闪店的“第一眼吸睛造型、高出片率打卡动线、小红书/朋友圈自然裂变钩子、产品体验与核销转化闭环”，并主动兼顾商场夜间进撤场、阻燃材质和周末大客流排队管控。'
  },
  roadshow: {
    type: 'roadshow',
    label: '路演巡展 / Roadshow',
    shortLabel: '路演巡展',
    tagline: '多城模块化高复用 · 快拆快装控本 · 室内外双场景自适应',
    coreFocus: [
      '主体结构模块化与卡扣快装设计，显著降低多站物流、仓储与折旧成本',
      '一套主视觉与核心装置同时适配不同尺寸的商圈中庭或户外广场',
      '户外抗风配重、防雨防晒预案与快速转场时间窗控制',
      '标准化执行手册与单站轻量化人员配置'
    ],
    criticalRisks: [
      '结构过于脆性或非模块化导致第 2 站起翻新维修费飙升',
      '跨城物流运输延误与各城市商场/广场报批政策差异',
      '户外大风降雨天气下的安全配重与电子设备防水风险'
    ],
    typicalZones: [
      '模块化可变形主门头与品牌标识',
      '核心展品/体验主台（快拆结构）',
      '低故障率互动游戏与派样区',
      '移动式打卡拍照装置',
      '便携物料储藏与接待服务台'
    ],
    budgetCategories: [
      '标准化视觉与模块化结构设计',
      '可复用主体道具首站制作（按复用折旧评估）',
      '各站点翻新维护与消耗性画面替换',
      '跨城专车物流与仓储调度',
      '各站进撤场搭建与地方执行人力',
      '便携AV/灯光与户外防风配重租赁',
      '巡展保险与各地场地报批杂费'
    ],
    promptGuidelines:
      '聚焦多城路演巡展的“模块化结构复用率、拆装与跨城运输成本、不同场地尺寸弹性适配、低故障率互动机制”，必须明确区分“首站制作可复用资产”与“每站消耗性更换物料”。'
  },
  booth: {
    type: 'booth',
    label: '小型展会 / 参展商 Booth',
    shortLabel: '小型展会',
    tagline: '3秒过道截流 · 紧凑空间高效分区 · 留资获客与商务洽谈并重',
    coreFocus: [
      '3 秒过道视觉截流（门头高度、灯箱亮度、核心产品痛点大字标题）',
      '紧凑面积（18-72㎡）下的科学坪效切分：展示区 / 体验互动 / 洽谈区 / 储藏间',
      '高转化获客机制（扫码留资、产品演示预约、精准礼品分层派发）',
      '展馆特装规范（限高 4.4m/4.5m、审图费、消防安全、施工证与加班电费）'
    ],
    criticalRisks: [
      '展馆特装审图截止日通常在开展前 15-20 天，逾期产生加急费',
      '忽略展位内部隐蔽储藏空间，导致纸箱与物料裸露影响品牌形象',
      '灯光色温不统一或过暗，在强竞争展馆中被隔壁大展位淹没'
    ],
    typicalZones: [
      '高亮度吸睛门头与过道截流区',
      '核心产品/方案演示主岛台',
      '扫码留资与轻量互动体验角',
      '半私密商务洽谈区',
      '隐蔽储物间与设备配电区'
    ],
    budgetCategories: [
      '展位3D效果图、施工图与报馆审图',
      '特装结构搭建（木作/铝型材灯箱/烤漆）',
      '展位高亮照明与屏幕租赁',
      '产品陈列展具与平面画面喷绘',
      '留资互动道具与商务茶歇礼品',
      '主场管理费、审图费、电箱接驳与施工证',
      '进撤场搭建运输与现场维保'
    ],
    promptGuidelines:
      '聚焦参展商小型特装展位的“过道3秒视觉截流、紧凑面积下的展示/互动/洽谈/储藏黄金配比、精准B端/C端扫码留资机制”，并严守展馆特装限高、审图节点与主场费用控制。'
  }
}

export interface CapabilityMeta {
  key: AICapability
  label: string
  description: string
  recommendedHint: string
}

export const AI_CAPABILITY_META: Record<AICapability, CapabilityMeta> = {
  agent_chat: {
    key: 'agent_chat',
    label: 'Agent 自由对话与客策咨询',
    description: '落地页与侧边协作者对话：Brief 咨询、话术拟定、预算核查与方案比选',
    recommendedHint: '优先本地 Agent（Antigravity / Codex）或强推理文本 API'
  },
  brief_decode: {
    key: 'brief_decode',
    label: 'Brief 拆解与缺口分析',
    description: '提取显性/隐含需求，生成针对性人机对齐追问卡片',
    recommendedHint: '优先本地 Agent（Antigravity / Codex）或强推理文本 API'
  },
  strategy_research: {
    key: 'strategy_research',
    label: '多套策略创意与联网调研',
    description: '核心重头戏：联网搜索线下案例与参考图，并行产出多套方案、导图与 PPT 大纲',
    recommendedHint: '强烈推荐本地 Agent（Antigravity / Codex），原生具备规划与搜索工具链'
  },
  creative_refine: {
    key: 'creative_refine',
    label: '导图深化与 PPT 文案润色',
    description: '针对单个导图节点局部扩写、降本替换工艺、优化提案文案网感',
    recommendedHint: '本地 Agent 或快速文本模型 API'
  },
  visual_generate: {
    key: 'visual_generate',
    label: '空间与视觉概念生图（独立通道）',
    description: '按空间分区与视觉调性生成氛围概念图，嵌入灵感板与 PPT',
    recommendedHint: '独立配置生图 API（Imagen / GPT-Image / Flux / 即梦等）'
  },
  execution_plan: {
    key: 'execution_plan',
    label: '初始报价、物料与倒排拆解',
    description: '将选定策略结构化拆解为点位物料清单、预算估算区间与倒排里程碑',
    recommendedHint: '本地 Agent 或强 JSON 稳定性 API'
  }
}

export const REASONING_EFFORT_OPTIONS: Array<{
  value: ReasoningEffort
  label: string
  shortLabel: string
}> = [
  { value: 'low', label: '低', shortLabel: '低' },
  { value: 'medium', label: '中', shortLabel: '中' },
  { value: 'high', label: '高', shortLabel: '高' },
  { value: 'xhigh', label: '极高', shortLabel: '极高' },
  { value: 'max', label: '最大', shortLabel: '最大' },
  { value: 'ultra', label: 'Ultra', shortLabel: 'Ultra' }
]

export interface ProviderCatalogEntry {
  kind: AIProviderKind
  shortLabel: string
  defaultModel: string
  defaultEffort?: ReasoningEffort
  supportsEffort: boolean
  efforts: ReasoningEffort[]
  models: ProviderModelOption[]
}

type RawCatalogFile = {
  version: string
  providers: Record<
    AIProviderKind,
    {
      shortLabel: string
      defaultModel: string
      defaultEffort?: ReasoningEffort
      supportsEffort: boolean
      efforts?: ReasoningEffort[]
      models: ProviderModelOption[]
    }
  >
}

const rawCatalog = modelsCatalogJson as unknown as RawCatalogFile

export const MODELS_CATALOG_VERSION = rawCatalog.version

export const PROVIDER_MODEL_CATALOG: Record<AIProviderKind, ProviderCatalogEntry> = (
  Object.keys(rawCatalog.providers) as AIProviderKind[]
).reduce(
  (acc, kind) => {
    const entry = rawCatalog.providers[kind]
    acc[kind] = {
      kind,
      shortLabel: entry.shortLabel,
      defaultModel: entry.defaultModel,
      defaultEffort: entry.defaultEffort,
      supportsEffort: entry.supportsEffort,
      efforts: entry.efforts || [],
      models: entry.models
    }
    return acc
  },
  {} as Record<AIProviderKind, ProviderCatalogEntry>
)
