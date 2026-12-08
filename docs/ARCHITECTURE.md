# AE Studio — 系统架构与技术设计文档（Architecture v1.0）

## 1. 技术栈选型总览

| 层级 | 技术选型 | 选型理由 |
| :--- | :--- | :--- |
| **桌面容器** | **Electron + electron-vite** | 主进程原生为 Node.js，接入本地 CLI Agent（ACP / stdio）、运行文档解析与 Office 导出零障碍；在 macOS 上支持原生 `hiddenInset` 标题栏、`vibrancy` 毛玻璃侧栏与原生菜单，同时无痛打包 Windows。 |
| **前端框架** | **React 19 + TypeScript + Vite** | 生态成熟，复杂交互画布（思维导图、PPT 编辑器、多维表格）开发效率最高。 |
| **UI 与视觉体系** | **Tailwind CSS v4 + Lucide Icons + 自定义 macOS HIG Token** | 精准复刻 macOS 原生毛玻璃侧栏、细微边框、系统字体栈（`-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC"`）与明暗主题切换。 |
| **状态管理** | **Zustand** | 轻量、无样板代码，方便管理当前活动项目状态、多视图同步与 Agent 流式事件。 |
| **思维导图引擎** | **@xyflow/react (React Flow) + Dagre 自动布局** | 支持富内容自定义节点（标签、预算标记、参考图缩略图、勾选状态、节点级 AI 指令按钮），远超纯静态脑图库。 |
| **文档导出与解析** | **`pptxgenjs`（导出 `.pptx`）、`xlsx` / `exceljs`（导出 `.xlsx`）** | 主进程直接生成客户与工厂可编辑的标准 Office 文件。 |
| **数据校验** | **Zod** | 严格约束本地 Agent 与 API 返回的 JSON 结构，配合容错提取与自动修复，保证导图/PPT/报价表渲染稳定。 |
| **本地持久化** | **Local-First 双层存储（SQLite / JSON Store + 本地可读项目目录）** | 既保证结构化查询与台账联动，又让每个项目对应一个清晰可读的本机文件夹，便于本地 Agent（Antigravity / Codex）直接读写上下文与缓存参考图。 |

---

## 2. 总体系统架构

```mermaid
flowchart TB
    subgraph Renderer["Renderer Process (React + TypeScript)"]
        UI1["macOS Native Shell<br/>Vibrancy Sidebar · Titlebar · ⌘K Palette"]
        UI2["Workspaces<br/>客户大脑 · Brief对齐 · 策略创意工坊 · 落地框架"]
        UI3["Interactive Views<br/>React Flow 思维导图 · Moodboard · Deck 编辑器 · 台账表"]
        UI4["Agent Copilot Drawer<br/>流式思考轨迹 · 工具调用进度 · 局部指令"]
    end

    subgraph Preload["Preload Bridge (Typed IPC)"]
        IPC["window.aeStudio API<br/>(contextIsolation: true, sandboxed)"]
    end

    subgraph Main["Main Process (Node.js + TypeScript)"]
        SvcStore["Workspace & Storage Service<br/>SQLite / Repository + 项目文件夹管理"]
        SvcAI["AI Runtime & Model Router<br/>任务路由 · Prompt/Skill 注入 · Zod 校验"]
        SvcDoc["Document & Export Service<br/>Brief 解析 · PPTX / XLSX / MD 导出"]
        SvcWeb["Research & Asset Cache<br/>参考图下载缓存 · 来源元数据"]

        subgraph Providers["AI Provider Adapters"]
            P1["AntigravityAdapter (ACP / CLI)"]
            P2["CodexAdapter (codex exec --json)"]
            P3["Extensible Local Agents<br/>(Claude Code / Kimi Code 预留)"]
            P4["DirectAPIAdapter<br/>(OpenAI / Anthropic / Gemini / ImageGen)"]
        end
    end

    Renderer <--> Preload
    Preload <--> Main
    SvcAI --> Providers
    P1 -.->|"cwd = 项目目录"| LocalFS["本地项目目录<br/>brief / context / research / exports"]
    P2 -.->|"cwd = 项目目录"| LocalFS
    SvcStore <--> LocalFS
```

---

## 3. macOS 原生桌面设计规范

为确保 macOS 端呈现纯粹的原生客户端质感（同时保证 Windows 正常可用），窗口与界面遵循以下约定：

1. **窗口形态（Main Process `BrowserWindow`）**：
   - **macOS**：
     - `titleBarStyle: 'hiddenInset'`
     - `trafficLightPosition: { x: 16, y: 15 }`
     - `vibrancy: 'sidebar'`，`visualEffectState: 'active'`
     - 顶部预留 `44px` 拖拽区（`-webkit-app-region: drag`），交互控件显式声明 `no-drag`。
   - **Windows**：
     - `titleBarStyle: 'hidden'` + `titleBarOverlay` 融合原生最小化/最大化/关闭按钮。
2. **三栏空间布局**：
   - **左侧栏（232px，可折叠 `⌘\`）**：毛玻璃通透底色，顶部留白避开红黄绿交通灯；分为「全局工作区（项目、客户大脑、灵感库）」与「当前项目阶段导航（01 Brief 对齐 → 02 策略创意 → 03 落地框架）」，底部常驻本机 Agent 就绪指示灯与设置入口。
   - **主画布（Fluid）**：实色纯净背景（浅色 `#FFFFFF` / `#F8F9FB`，深色 `#141518`），顶部工具栏内嵌视图切换分段控制器（macOS Segmented Control 风格）与主操作按钮（导出 PPT / 生成策略等）。
   - **右侧 Agent 抽屉（340px，可折叠 `⌘I`）**：实时展示 Agent 执行流、引用上下文、运行历史，以及面向当前选中对象的快捷微调输入框。
3. **快捷键体系**：
   - `⌘N` 新建活动项目、`⌘K` 全局命令面板、`⌘1~3` 快速切换项目阶段、`⌘\` 切换侧边栏、`⌘I` 切换 Agent 抽屉、`⌘,` 打开模型与 Agent 路由设置。

---

## 4. AI Runtime 核心架构（本地 Agent 优先 + 多能力路由）

### 4.1 能力角色路由表（Capability-Based Routing）

AE Studio 不强迫所有环节都用同一个模型，而是按任务特征拆分为 5 个可独立配置的路由槽位（Capability Slots）：

| Capability Key | 用途说明 | 推荐主通道 | 后备通道 |
| :--- | :--- | :--- | :--- |
| `brief_decode` | Brief 结构化拆解、隐含诉求挖掘、对齐追问生成 | 本地 Agent（Antigravity / Codex） | Direct Text API |
| `strategy_research` | 多套策略创意构思、联网检索真实案例与参考图 | 本地 Agent（Antigravity / Codex） | Direct API + 联网搜索工具 |
| `creative_refine` | 思维导图局部扩写、PPT 逐页文案与口播润色 | 本地 Agent 或快速文本 API | Direct Text API |
| `visual_generate` | 空间与主视觉概念氛围图生成（可选） | 独立生图 API（Imagen / GPT-Image / Flux / 即梦等） | 联网搜索参考图 |
| `execution_plan` | 初始报价估算、物料点位拆解、倒排框架生成 | 本地 Agent（Antigravity / Codex） | Direct Text API（Structured JSON） |

每个槽位支持配置：
- `primary`: 首选 Provider + 可选子模型覆盖
- `fallback`: 首选不可用或超时时的自动降级 Provider
- `temperature` / `extraArgs`

### 4.2 统一 `AIProviderAdapter` 契约

```ts
export type ProviderKind =
  | 'local-antigravity'
  | 'local-codex'
  | 'local-claude-code'
  | 'local-kimi-code'
  | 'api-openai-compat'
  | 'api-anthropic'
  | 'api-gemini'
  | 'api-image'

export interface ProviderDetectionResult {
  kind: ProviderKind
  available: boolean
  executablePath?: string
  version?: string
  statusMessage: string
}

export interface AgentRunRequest {
  runId: string
  capability: AICapability
  workspaceDir: string
  systemInstruction: string
  prompt: string
  outputSchemaName?: string
  modelOverride?: string
  signal?: AbortSignal
}

export type AgentStreamEvent =
  | { type: 'status'; message: string }
  | { type: 'thinking'; delta: string }
  | { type: 'tool_call'; toolName: string; summary: string }
  | { type: 'tool_result'; toolName: string; summary: string }
  | { type: 'text_delta'; delta: string }
  | { type: 'completed'; rawOutput: string; structuredData?: unknown }
  | { type: 'error'; message: string; recoverable: boolean }
```

### 4.3 首批重点适配器设计：Google Antigravity & OpenAI Codex

1. **Google Antigravity 适配器（`AntigravityAdapter`）**：
   - **自动探测**：扫描 `PATH` 及常见 macOS/Windows 安装路径中的 `antigravity` / `agy` 可执行文件，检查是否支持 ACP（Agent Client Protocol）或 CLI headless 运行模式，支持用户在设置页手动指定自定义二进制路径与参数。
   - **协议交互**：
     - 优先使用 **ACP（JSON-RPC 2.0 over stdio）** 会话：初始化 `initialize` → 创建 `session/new`（挂载当前活动项目的 `workspaceDir`）→ 发送 `session/prompt`，实时消费 `session/update` 通知（思考、工具调用、搜索、文本增量）并映射为 `AgentStreamEvent`。
     - 兼容 CLI 一次性运行模式作为降级方案。
2. **OpenAI Codex 适配器（`CodexAdapter`）**：
   - **自动探测**：检测 `codex --version` 与可执行路径（支持 Homebrew / npm global / 自定义路径）。
   - **协议交互**：
     - 通过受控子进程执行 `codex exec --json --cd <workspaceDir>`（可配置 `--model`、`--sandbox workspace-write` 或 `read-only`、以及 `-o <outputFile>` 捕获最终结构化输出）。
     - 逐行解析 NDJSON 事件流（`thread.started`、`item.started`、`item.completed`、`agent_message`、command/web_search 工具事件），实时推送至 Renderer 右侧抽屉。
3. **结构化输出稳定性保障（Workspace Context Contract）**：
   - 每次执行任务前，主进程将项目上下文渲染为清晰可读的本地 Markdown 文件写入 `<workspaceDir>/.ae-context/`：
     - `client-brain.md`（客户档案、调性、决策人偏好、红线）
     - `domain-preset.md`（快闪 / 巡展 / 小型展会专属行业评估准则）
     - `aligned-brief.md`（原始 Brief + 已对齐问答快照）
   - 约定 Agent 除返回自然语言说明外，按明确 JSON Fence（或写入指定输出文件 `.ae-context/output-<runId>.json`）产出结构化数据，主进程使用 **Zod Schema** 校验并回写数据库；若校验失败，自动触发一次带错误详情的轻量修复提示。

---

## 5. 本地数据模型与项目目录结构

### 5.1 本地可读项目目录结构

默认位于用户数据目录（如 macOS `~/Library/Application Support/AE Studio/data/`），并支持在设置中自定义根目录（方便与 iCloud / 个人备份目录同步）：

```text
AE Studio Data/
├── ae-studio.db               # SQLite 主数据库（或 V1 轻量本地持久化库）
├── settings.json              # Provider 路径、路由配置（敏感 API Key 经 Electron safeStorage 加密）
└── projects/
    └── <project-slug>/
        ├── .ae-context/       # 供本地 Agent 直接读取的上下文快照与输出缓冲
        ├── brief/             # 客户原始 Brief 附件（PDF/DOCX/图片）
        ├── assets/            # 下载缓存的网络参考图与 AI 生图文件
        └── exports/           # 导出的 .pptx / .xlsx / .md 交付物
```

### 5.2 核心领域实体（TypeScript Shared Schema）

- **Client（客户大脑）**：`id`, `name`, `industry`, `brandTone[]`, `visualKeywords[]`, `targetAudience`, `stakeholders[]`（姓名/角色/审美偏好/核心关切）, `redlines[]`, `notes`, `updatedAt`
- **Project（活动项目）**：`id`, `clientId`, `name`, `eventType`（`popup` | `roadshow` | `booth`）, `stage`（`brief` | `strategy` | `execution`）, `city`, `targetDate`, `budgetMin`, `budgetMax`, `venueType`, `venueAreaSqm`, `workspaceDir`, `createdAt`, `updatedAt`
- **BriefWorkspace（Brief 拆解与对齐）**：
  - `rawText`, `attachments[]`
  - `decoded`: `{ summary, businessGoals[], kpis[], audienceProfile, mandatories[], constraints[], implicitNeeds[], missingGaps[] }`
  - `alignmentQuestions[]`: `{ id, category, question, rationale, suggestedOptions[], selectedOptions[], customAnswer, status: 'pending' | 'answered' | 'ask_client' }`
  - `privateNotes`（AE 私下掌握的客户口头信息）, `isAligned`
- **StrategyDirection（策略创意方向）**：
  - `id`, `projectId`, `label`（如“方向 A”）, `title`, `positioningTag`, `insight`, `bigIdea`, `slogan`, `visualDirection`, `toneKeywords[]`, `budgetFitScore`, `feasibilityNotes[]`, `spatialZones[]`, `interactionMechanics[]`, `viralHooks[]`, `isPrimary`
- **MindmapData（思维导图状态）**：
  - 基于 StrategyDirection 自动生成，并支持用户自由增删改及跨方案分支融合；包含 `nodes[]`（带 `category`, `title`, `detail`, `sourceDirectionId`, `estimatedCostTag`, `referenceIds[]`）与 `edges[]`。
- **ReferenceItem（案例与参考图）**：
  - `id`, `projectId`, `type`（`case_study` | `visual_ref` | `ai_concept`）, `title`, `sourceName`, `sourceUrl`, `imageUrl`, `localImagePath`, `category`（`spatial` | `facade` | `interaction` | `lighting` | `graphic`）, `highlights[]`, `tags[]`, `linkedZone`, `isStarred`
- **DeckSlide（PPT 提案页面）**：
  - `id`, `projectId`, `orderIndex`, `slideType`, `title`, `subtitle`, `keyMessage`, `bullets[]`, `layoutHint`, `visualNotes`, `speakerNotes`, `referenceIds[]`
- **ExecutionBlueprint（初步落地框架）**：
  - `materials[]`: `{ id, zoneName, itemName, category, dimensions, craftSpec, quantity, unit, reusable, leadTimeDays, estimatedUnitPrice, notes }`
  - `budgetItems[]`: `{ id, category, name, spec, quantity, unit, unitPriceMin, unitPriceMax, priority: 'must' | 'recommended' | 'optional', notes }`
  - `milestones[]`: `{ id, phase, title, daysBeforeEvent, ownerRole, deliverable, riskWarning }`

---

## 6. 仓库目录结构与 V1 实施节奏

```text
ae-studio/
├── docs/
│   ├── PRD.md                      # 产品需求文档
│   └── ARCHITECTURE.md             # 系统架构设计文档
├── src/
│   ├── shared/                     # 主进程与渲染进程共享的类型、Zod Schema、行业预设、常量
│   │   ├── types.ts
│   │   ├── presets.ts              # 快闪 / 巡展 / 小型展会三套行业策略与报价预设
│   │   └── ipc.ts                  # 类型安全 IPC 契约定义
│   ├── main/                       # Electron 主进程（Node.js）
│   │   ├── index.ts                # 窗口生命周期、macOS Vibrancy / 菜单栏配置
│   │   ├── ipc.ts                  # IPC 处理器注册
│   │   ├── storage/                # 本地数据库 + 项目目录持久化 + 初始示例数据
│   │   ├── ai/                     # AI Runtime、路由表、Antigravity/Codex/API 适配器、Mock/Demo 回退
│   │   └── export/                 # PPTX / XLSX / Markdown 导出引擎
│   ├── preload/
│   │   └── index.ts                # 安全暴露 window.aeStudio
│   └── renderer/                   # React 前端工作台
│       ├── index.html
│       ├── src/
│       │   ├── App.tsx
│       │   ├── styles/             # macOS HIG 视觉变量与 Tailwind v4 配置
│       │   ├── store/              # Zustand 全局与当前项目状态
│       │   ├── components/         # macOS Shell（Sidebar / Titlebar / CommandPalette / AgentDrawer）
│       │   └── features/
│       │       ├── clients/        # 客户大脑（品牌档案）
│       │       ├── brief/          # 01 Brief 导入、拆解卡片与交互式对齐
│       │       ├── strategy/       # 02 策略创意工坊（多方案对比 / React Flow 脑图 / 灵感板 / PPT 编辑器 / 大纲）
│       │       ├── execution/      # 03 初步落地框架（初始报价 / 物料点位 / 倒排框架）
│       │       ├── library/        # 个人灵感与案例资产库
│       │       └── settings/       # 本地 Agent 探测与 AI 能力路由配置
└── package.json
```

### V1 工程迭代里程碑
- **Milestone 1（当前交付）**：文档落盘 + Electron macOS 原生应用骨架 + 完整类型系统与本地持久化 + 客户大脑/Brief 对齐/策略创意工坊（含交互式 React Flow 思维导图、案例参考板、PPT 逐页编辑器、大纲）/落地框架（初始报价+物料+倒排）完整可交互界面 + Antigravity/Codex 本地探测与适配框架 + PPTX/XLSX/MD 导出能力 + 内置一套真实的“香氛品牌快闪 Pop-up”示例项目方便即开即体验。
- **Milestone 2**：接入真实本机 Antigravity ACP 与 Codex CLI 端到端联调（附带 Prompt/Schema 调优与实时参考图抓取缓存）。
- **Milestone 3**：支持客户原始 PDF/DOCX Brief 文件拖拽解析、AI 节点级局部改写与跨方案融合增强、可选独立文生图接入。
