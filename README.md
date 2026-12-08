# AE Studio — 客策一体 AI 工作空间

> 面向线下活动广告 AE 的 **Local-First 个人超级桌面工作台**，聚焦 **快闪空间（Pop-up）**、**路演巡展（Roadshow）** 与 **小型展会（参展商 Booth）** 三大线下体验场景。  
> **macOS 原生体验优先**（兼容 Windows），**优先接入本机 AI Agent**（Google Antigravity、OpenAI Codex），并以 Direct API、独立生图通道与内置离线推演引擎作为后备兜底。

---

## 核心闭环

```mermaid
flowchart LR
    C["客户大脑<br/>品牌调性 / 决策人偏好 / 红线"] -.->|"自动同步 .ae-context/"| S1
    S1["01 Brief 拆解与对齐<br/>多格式文档解析 / 缺口识别 / 问答卡"] --> S2["02 策略与创意工坊<br/>多方向对比 · 导图 · 灵感板 · PPT · 大纲"]
    S2 --> S3["03 初始落地框架<br/>报价估算 · 点位物料 · 倒排里程碑"]
    S3 --> E["一键交付导出<br/>.pptx / .xlsx / .md"]
```

---

## 核心功能特性

### 1. 客户大脑（Client Hub）
- 为每个品牌客户建立本地持久化档案：行业分类、品牌调性、视觉关键词、目标客群、关键决策人（审美偏好与核心关切）、绝对红线及 AE 私域备注。
- 档案变更后自动同步写入各关联项目的 `.ae-context/client-brain.md`，供本地 Agent 在推演时直接读取。

### 2. 01 Brief 拆解与人机对齐
- **多渠道与多格式导入**：支持粘贴客户文字、文件选择或直接拖拽导入：
  - 纯文本 / 结构化文本：`.txt`、`.md`、`.csv`、`.json`
  - Office 文档：`.docx`（ZIP/XML 段落提取）、`.pptx`（逐页文本提取）、`.xlsx`（多工作表提取）
  - PDF 与图片：`.pdf`（基础文本流提取并归档原件供本地 Agent 直读）、`.png` / `.jpg` / `.jpeg` / `.webp`（原件归档至项目 `brief/` 目录）
- **AI 结构化拆解**：结合快闪 / 巡展 / 展会垂直领域预设，提取核心命题、商业目标、KPI、受众画像、核心卖点、必选项、约束条件、隐含诉求与信息缺口。
- **交互式对齐问答卡片（`AlignmentCardDeck`）**：
  - 支持**卡组 / 列表**双视图切换、进度统计与待处理问题快速跳转。
  - 支持**单选 / 多选**模式自动推断与手动切换、自定义回答补充、标记「待向客户确认」及问题增删改。
  - 支持录入 **AE 私下补充上下文**，确认对齐后自动生成 `.ae-context/aligned-brief.md` 基准快照。

### 3. 02 多套策略与创意工坊（五视图联动）
基于同一份结构化策略数据，通过顶部 macOS 分段控制器无缝切换：
- **多方向对比（Directions）**：并行生成 3 套差异化策略方向（含定位标签、洞察、Big Idea、Slogan、视觉定调、空间分区面积占比与工艺提示、互动机制、UGC 传播钩子、预算契合度评分与可行性排雷），支持详情展开、切换主推方向以及跨方案分支融合进思维导图。
- **交互式思维导图（Mindmap）**：基于 `@xyflow/react` 构建自定义策略树节点，支持采纳/停用标记、增删改节点，以及**节点级 AI 局部深化、降本优化与扩写子节点**。
- **灵感与案例参考板（Moodboard）**：
  - 按 `空间造型 / 门头与坪效 / 互动机制 / 灯光材质 / 平面延展` 分类筛选，支持灯箱预览、星标收藏与手动添加。
  - 内置联网公开图库检索（**Openverse** + **Wikimedia Commons**，内置中文线下场景关键词自动映射），一键下载缓存至项目 `assets/` 目录并通过自定义 `ae-asset://` 协议安全加载（兼容中文项目 slug）。
  - 支持按空间分区调用**独立生图模型 API** 生成概念氛围图；未配置时自动降级为联网检索并缓存参考图。
- **PPT 提案大纲编辑器（Deck）**：Keynote 风格左侧缩略轨，支持逐页编辑标题、副标题、核心观点、要点列表、版式建议、视觉提示与演讲口播备注，支持上下调序、增删页及绑定本地参考图。
- **结构化文字大纲（Outline）**：一键复制发微信/飞书/邮件提前对焦方向，支持导出 `.md`。

### 4. 03 初始落地框架（Execution Blueprint）
将主推策略与思维导图已采纳节点一键拆解为三张可编辑台账：
- **初始报价估算表**：按科目管理规格、数量、单价上下限与优先级（必选 / 推荐 / 备选），实时汇总预算区间并与 Brief 预算红线自动对比（超过 `92%` 紧绷提醒、超出上限高亮告警）。
- **初始点位物料清单**：关联空间分区、参考尺寸、建议材质工艺、巡展可复用标记、制作工期与预估单价。
- **初步倒排框架**：依据目标开展日自动计算 `D-N` 对应日历日期、负责角色、核心交付物与风险提示。

### 5. 交付物一键导出
- **PowerPoint（`.pptx`）**：16:9 宽屏排版，深色封面 + 内容页双栏卡片，自动嵌入已缓存至本地的参考图片，并将口播文案写入演讲者备注（Speaker Notes）。
- **Excel（`.xlsx`）**：包含 3 个工作表——`初始报价估算表`（内嵌行级乘法与 `SUM` 实时公式）、`初始物料点位清单`、`初步倒排框架`（自动推算日历日期）。
- **Markdown（`.md`）**：汇总全部策略方向、已采纳导图节点、PPT 提案大纲与初始预算估算。

### 6. 个人灵感库、Agent 协作者与内置示例
- **跨项目灵感与案例库（Library）**：聚合所有项目的参考图与案例，支持关键词搜索、分类筛选与星标过滤。
- **Agent 协作者抽屉（`⌘I`）**：根据当前阶段（Brief / 策略 / 选中导图节点 / 报价物料）动态提供快捷指令；运行中仅以单张实时状态卡展示最新进度（状态、工具调用、思考摘要、整理输出），支持随时中止，完成后仅保留精简结果摘要。
- **开箱即用示例数据**：首次启动自动初始化 2 个示例客户（`松间集 SONGJIAN`、`极光智行 AURORA`）与 2 个示例项目（`雾隐松风 · 静安嘉里秋季新品快闪`、`极光智行 · 2027 华东五城轻户外巡展`）。

---

## AI 本地 Agent 与能力路由

AE Studio 优先探测并复用本机已安装认证的 AI Agent，同时支持按 **5 个任务能力槽位** 独立配置主通道、降级后备与模型覆盖，所有结构化输出均经过 JSON Fence 提取、字段归一化与 **Zod Schema** 严格校验。

### 支持的引擎适配器

| 类别 | Provider Key | 说明 |
| :--- | :--- | :--- |
| **本地 Agent** | `local-antigravity` | 自动探测 `agy` / `antigravity-acp` / `antigravity`；优先使用 **ACP (JSON-RPC 2.0 over stdio)**，不可用时自动降级为 `agy -p` 非交互 CLI |
| **本地 Agent** | `local-codex` | 自动探测 `codex`；以 `codex exec --json --ephemeral --skip-git-repo-check --sandbox read-only` 挂载项目目录执行并实时消费 NDJSON 流 |
| **本地 Agent（预留）** | `local-claude-code` | 可扩展 CLI 适配器，探测本机 `claude` |
| **本地 Agent（预留）** | `local-kimi-code` | 可扩展 CLI 适配器，探测本机 `kimi` |
| **Direct API** | `api-openai-compat` | OpenAI 兼容 `/chat/completions` 接口（支持 DeepSeek / 通义千问 / OpenRouter 等自定义 Base URL） |
| **Direct API** | `api-anthropic` | Anthropic Claude `/v1/messages` 接口 |
| **Direct API** | `api-gemini` | Google Gemini `generateContent` 接口 |
| **独立生图 API** | `api-image` | OpenAI 兼容 `/images/generations` 接口（如 `gpt-image-1` / 中转生图端点） |
| **离线兜底** | `builtin-demo` | 内置本地推演引擎；当主/备通道均未就绪或结构化校验失败时自动接管流程 |

> 在设置页（`⌘,`）可为每个引擎自定义二进制路径、附加参数、API Base URL 与默认模型，并支持**一键重新探测**和**一键连通性测试**。

### 默认能力路由表

| 能力槽位 | 用途 | 默认主通道 | 默认后备通道 |
| :--- | :--- | :--- | :--- |
| `brief_decode` | Brief 拆解、隐含诉求挖掘与对齐追问 | `local-antigravity` | `local-codex` |
| `strategy_research` | 多套策略创意构思、案例调研与 PPT 大纲 | `local-antigravity` | `local-codex` |
| `creative_refine` | 思维导图节点局部深化、降本与扩写子节点 | `local-codex` | `local-antigravity` |
| `visual_generate` | 空间与视觉概念氛围图生成 | `api-image` | `builtin-demo`（联网图库检索） |
| `execution_plan` | 初始报价估算、物料点位与倒排拆解 | `local-codex` | `local-antigravity` |

---

## 技术栈

| 层级 | 技术选型 |
| :--- | :--- |
| **桌面容器与构建** | Electron 35 · electron-vite 3 · Vite 6 |
| **前端框架** | React 19 · TypeScript 5.7 |
| **样式与图标** | Tailwind CSS v4 · Lucide React · 自定义 macOS HIG 视觉变量 |
| **状态管理** | Zustand 5 |
| **思维导图画布** | `@xyflow/react` 12 |
| **Office 解析与导出** | `pptxgenjs` 3（`.pptx`）· `exceljs` 4（`.xlsx`） |
| **Schema 校验** | Zod 3 |
| **本地持久化** | 原子写入 JSON Store（`workspace.json`）+ 本地可读项目文件夹 |

---

## 快速开始

### 环境要求
- **Node.js**（建议使用 LTS / 20+）
- **pnpm**（`pnpm-workspace.yaml` 已配置允许 `electron` 与 `esbuild` 构建脚本）
- *可选*：本机安装并登录 Google Antigravity（`agy`）或 OpenAI Codex CLI（`codex`）；未安装也可通过 API 或内置离线引擎直接体验完整流程

### 安装与运行

```bash
# 1. 安装依赖
pnpm install

# 2. 启动桌面客户端开发模式（支持热更新）
pnpm dev

# 3. 仅运行 TypeScript 严格类型检查（Node + Web）
pnpm typecheck

# 4. 类型检查 + 生产构建（输出至 out/）
pnpm build

# 5. 预览已构建的 Electron 应用
pnpm start
```

> **提示（Electron 二进制修复）**：若首次通过 `pnpm install` 后遇到 Electron 本地二进制解压不完整，可从系统 Electron 缓存中一键修复：
> ```bash
> pnpm fix:electron
> ```

---

## 快捷键

| macOS | Windows / Linux | 功能 |
| :--- | :--- | :--- |
| `⌘K` | `Ctrl+K` | 打开全局命令面板（跳转项目/视图/AI 动作/导出） |
| `⌘N` | `Ctrl+N` | 新建线下活动项目 |
| `⌘1` / `⌘2` / `⌘3` | `Ctrl+1` / `2` / `3` | 切换当前项目阶段（01 Brief / 02 策略 / 03 报价物料） |
| `⌘\` | `Ctrl+\` | 折叠 / 展开左侧毛玻璃边栏 |
| `⌘I` | `Ctrl+I` | 打开 / 收起右侧 Agent 协作者抽屉 |
| `⌘,` | `Ctrl+,` | 打开 AI Agent 与模型路由设置 |

---

## 本地数据目录

所有业务数据均保存在本地 `app.getPath('userData')/ae-studio-data/`（macOS 默认路径：`~/Library/Application Support/AE Studio/ae-studio-data/`）：

```text
ae-studio-data/
├── workspace.json                 # 客户档案、项目数据、路由配置与最近运行摘要（原子写入）
└── projects/
    └── <project-slug>/
        ├── .ae-context/           # 供本地 Agent 直接读取的上下文快照
        │   ├── client-brain.md    # 客户大脑档案
        │   ├── domain-preset.md   # 快闪 / 巡展 / 展会行业评估准则
        │   └── aligned-brief.md   # 原始 Brief + 人机对齐结论 + 私域备注
        ├── brief/                 # 客户原始 Brief 附件原件
        ├── assets/                # 联网下载缓存的参考图与 AI 概念生图
        └── exports/               # 导出的 .pptx / .xlsx / .md 交付物默认目录
```

> **安全说明**：当前版本（`v0.1.0`）将选填的 Direct API Key 保存在本地 `workspace.json` 中，尚未接入系统钥匙串加密；请勿将该数据目录同步至公开仓库。后续版本计划引入 Electron `safeStorage` 加密与 SQLite 存储。

---

## 仓库目录结构

```text
ae-studio/
├── docs/
│   ├── PRD.md                              # 产品需求文档（v1.0）
│   └── ARCHITECTURE.md                     # 系统架构与技术设计文档（v1.0）
├── scripts/
│   └── ensure-electron.mjs                 # Electron 本地缓存二进制修复脚本
├── src/
│   ├── shared/
│   │   ├── types.ts                        # 核心领域类型与 Zod Schema
│   │   ├── presets.ts                      # 快闪 / 巡展 / 小型展会预设与 AI 能力元信息
│   │   └── ipc.ts                          # 类型安全的 IPC 通道与 API 契约
│   ├── preload/
│   │   ├── index.ts                        # 通过 contextBridge 暴露 window.aeStudio
│   │   └── index.d.ts                      # 渲染进程全局类型声明
│   ├── main/
│   │   ├── index.ts                        # 窗口生命周期、macOS Vibrancy、原生菜单与 ae-asset:// 协议
│   │   ├── ipc.ts                          # 主进程 IPC 处理器注册
│   │   ├── storage/
│   │   │   ├── store.ts                    # LocalWorkspaceStore 持久化与 .ae-context/ 同步
│   │   │   └── seed.ts                     # 默认配置与两套内置示例项目数据
│   │   ├── ai/
│   │   │   ├── runtime.ts                  # 多能力路由、自动降级、流式事件与内置兜底引擎
│   │   │   ├── prompts.ts                  # Prompt 模板、JSON 提取与字段归一化
│   │   │   ├── types.ts                    # 适配器接口与可执行文件探测工具
│   │   │   └── adapters/
│   │   │       ├── antigravity.ts          # Antigravity ACP (JSON-RPC 2.0) / CLI 适配器
│   │   │       ├── codex.ts                # OpenAI Codex CLI (exec --json) 适配器
│   │   │       └── extensible.ts           # Claude/Kimi CLI 与 Direct Text/Image API 适配器
│   │   ├── parsers/
│   │   │   └── briefParser.ts              # 多格式 Brief 文档解析器
│   │   ├── research/
│   │   │   └── research.ts                 # Openverse / Wikimedia 检索与本地图片缓存
│   │   └── export/
│   │       └── exporter.ts                 # PPTX / XLSX / Markdown 导出引擎
│   └── renderer/
│       ├── index.html
│       └── src/
│           ├── App.tsx                     # 三栏原生桌面壳、主题同步与全局快捷键
│           ├── store/useWorkspaceStore.ts  # Zustand 全局工作空间状态管理
│           ├── styles/index.css            # Tailwind v4 与 macOS 视觉样式
│           ├── components/                 # Sidebar / CommandPalette / AgentCopilotDrawer / NewProjectModal
│           └── features/
│               ├── projects/               # 全部活动项目总览
│               ├── clients/                # 客户大脑档案管理
│               ├── brief/                  # 01 Brief 拆解与交互式对齐卡组
│               ├── strategy/               # 02 多方向 / 脑图 / 灵感板 / PPT / 大纲
│               ├── execution/              # 03 初始报价 / 物料点位 / 倒排框架
│               ├── library/                # 跨项目个人灵感与案例资产库
│               └── settings/               # 本地 Agent 探测、连通测试与能力路由设置
├── electron.vite.config.ts
├── package.json
└── tsconfig*.json
```

---

## 设计文档与路线图

- **产品需求文档**：[docs/PRD.md](./docs/PRD.md)
- **系统架构设计**：[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)

### 后续演进方向
- **数据层加固**：API Key 接入 Electron `safeStorage` 加密，支持自定义数据根目录与 SQLite 持久化。
- **Agent 生态增强**：完善 `Claude Code` / `Kimi Code` 流式协议支持，增强 PDF/图片 Brief 的多模态解析。
- **执行中枢拓展（V2）**：碎片信息转变更单、供应商比价、现场 Rundown & AV Cue 总控表与结案报告生成。
- **分发打包**：补充 `electron-builder` macOS（`.dmg`）与 Windows（`.exe`）安装包构建配置。
