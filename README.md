<div align="center">
  <h1>AE Studio</h1>
  <p><strong>面向线下活动广告 AE 的 Local-First 客策一体 AI 桌面工作空间</strong></p>
  <p>聚焦快闪空间（Pop-up）、路演巡展（Roadshow）与小型展会（Booth），将客户档案、Brief 拆解对齐、多方向创意工坊、初始报价物料与跨项目灵感资产库整合进同一套 macOS 原生质感工作台（兼容 Windows）。</p>
  <p><sub>Electron 35 · React 19 · TypeScript 5.7 · Tailwind CSS v4 · Zustand 5 · React Flow 12</sub></p>
  <p>
    <img src="https://img.shields.io/badge/version-v0.1.0-10b981?style=flat-square" alt="Version v0.1.0" />
    <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-1f2937?style=flat-square" alt="Platform macOS | Windows" />
    <img src="https://img.shields.io/badge/runtime-Electron%2035%20%C2%B7%20React%2019-2563eb?style=flat-square" alt="Runtime Electron 35 · React 19" />
    <img src="https://img.shields.io/badge/architecture-Local--First-0f766e?style=flat-square" alt="Local-First" />
  </p>
  <p>
    <a href="#核心特性">核心特性</a> ·
    <a href="#界面预览">界面预览</a> ·
    <a href="#快速开始">快速开始</a> ·
    <a href="#能力矩阵与边界">能力矩阵与边界</a> ·
    <a href="#快捷键">快捷键</a> ·
    <a href="#开发与架构">开发与架构</a>
  </p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/hero-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/screenshots/hero-light.png" />
    <img src="./docs/screenshots/hero-dark.png" alt="AE Studio 策略与创意工坊 — 多方向对比视图" width="100%" />
  </picture>
</div>

---

## 核心特性

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>客户大脑（Client Hub）</strong><br />
      为品牌客户建立本地持久化档案（调性、视觉关键词、受众、决策人偏好与红线），保存后自动同步至关联项目 <code>.ae-context/client-brain.md</code>。
    </td>
    <td width="50%" valign="top">
      <strong>01 Brief 拆解与人机对齐</strong><br />
      导入文本、Office、PDF 与图片附件，按垂直场景预设提取 9 维核心信息，并通过交互式问答卡逐项确认隐含诉求与信息缺口。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>02 策略与创意工坊（五视图联动）</strong><br />
      基于同一份结构化数据无缝切换多方向对比、React Flow 交互思维导图、灵感参考板、Keynote 风格 PPT 大纲与结构化文字大纲。
    </td>
    <td width="50%" valign="top">
      <strong>03 初始落地框架</strong><br />
      将主推策略与已采纳导图节点一键拆解为带预算红线预警的初始报价估算表、点位物料清单与自动换算日历日期的 <code>D-N</code> 倒排里程碑。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>跨项目个人灵感与案例库</strong><br />
      统一收录网页剪藏（含 SSRF 防护与自动预览）、本地图片、文档与便签笔记，支持 SHA-256 去重、思考时间线及与项目空间分区双向流转（沉淀入库 / 复用绑定）。
    </td>
    <td width="50%" valign="top">
      <strong>本地 Agent 优先 &amp; 一键交付</strong><br />
      优先调度本机 Antigravity / Codex，支持 Direct API、独立生图与离线兜底引擎，配合阶段感知 Agent 抽屉（<code>⌘I</code>）与 <code>.pptx</code> / <code>.xlsx</code> / <code>.md</code> 一键导出。
    </td>
  </tr>
</table>

```mermaid
flowchart LR
    C["客户大脑 & 个人灵感库<br/>品牌红线 · 网页/图片/文档案例"] -.->|"自动同步 .ae-context/"| S1
    S1["01 Brief 拆解与对齐<br/>多格式解析 · 9 维提取 · 问答卡"] --> S2["02 策略与创意工坊<br/>多方向 · 导图 · 灵感板 · PPT · 大纲"]
    S2 --> S3["03 初始落地框架<br/>报价估算 · 点位物料 · 倒排里程碑"]
    S3 --> E["一键交付导出<br/>.pptx / .xlsx / .md"]
```

---

## 界面预览

<table>
  <tr>
    <td width="50%" valign="top" align="center">
      <img src="./docs/screenshots/brief-alignment.png" alt="01 Brief 拆解与对齐" width="100%" />
      <br /><b>01 Brief 拆解与人机对齐</b><br />
      <sub>提取 9 维结构化信息（含一句话核心命题），通过卡片/总览视图逐项对齐缺口</sub>
    </td>
    <td width="50%" valign="top" align="center">
      <img src="./docs/screenshots/strategy-mindmap.png" alt="02 策略思维导图" width="100%" />
      <br /><b>02 交互式策略思维导图</b><br />
      <sub>基于 React Flow 编排创意分支，支持采纳标记、节点级 AI 深化、降本与扩写</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" align="center">
      <img src="./docs/screenshots/execution-budget.png" alt="03 初始报价估算表" width="100%" />
      <br /><b>03 初始报价估算与落地台账</b><br />
      <sub>分项微调实时汇总预算区间与红线预警，联动点位物料清单与倒排里程碑</sub>
    </td>
    <td width="50%" valign="top" align="center">
      <img src="./docs/screenshots/library-hub.png" alt="个人灵感与案例资产库" width="100%" />
      <br /><b>跨项目个人灵感与案例库</b><br />
      <sub>支持网页、图片、文档与纯灵感 4 种形态，按客户/项目/分类检索并同步 AI 上下文</sub>
    </td>
  </tr>
</table>

---

## 快速开始

### 环境要求

- **Node.js** 20+（推荐 LTS）与 **pnpm**
- *可选*：本机已安装并登录 **Google Antigravity**（`agy` / `antigravity-acp`）或 **OpenAI Codex CLI**（`codex`）；未安装亦可直接通过设置页（`⌘,`）配置 Direct API，或使用内置离线引擎体验完整流程

### 从源码运行

```bash
pnpm install
pnpm dev
```

> [!NOTE]
> - **开箱即用**：首次启动会自动初始化 2 个示例客户（`松间集 SONGJIAN`、`极光智行 AURORA`）与 2 个示例项目，无需配置外部模型即可完整体验。
> - **发布形态**：当前 `v0.1.0` 仅提供源码构建运行，尚未集成 `electron-builder` 打包签名安装包（`.dmg` / `.exe`）。
> - **Electron 二进制修复**：若首次 `pnpm install` 后 Electron 本地二进制解压不完整，可执行 `pnpm fix:electron` 从本地缓存自动修复。

---

## 能力矩阵与边界

### AI 引擎适配器与默认能力路由

所有结构化输出均经过 JSON Fence 提取、字段归一化与 **Zod Schema** 校验；主/备通道不可用或校验失败时自动降级至 `builtin-demo`（`visual_generate` 自动回退至 Openverse / Wikimedia 公开图库检索缓存）。

| Provider Key | 类别 | 当前状态 | 说明与默认路由槽位 |
| :--- | :--- | :--- | :--- |
| `local-antigravity` | 本地 Agent | 已实现 | 探测 `agy` / `antigravity-acp` / `antigravity`，优先 ACP (JSON-RPC 2.0) 并可回退 `-p` CLI；默认主通道：`brief_decode`、`strategy_research` |
| `local-codex` | 本地 Agent | 已实现 | 探测 `codex`，以 `codex exec --json --ephemeral --sandbox read-only` 只读挂载项目目录；默认主通道：`creative_refine`、`execution_plan` |
| `local-claude-code` | 本地 Agent | 预留（默认关闭） | 通用 CLI 适配器，探测本机 `claude`；流式协议支持仍在规划中 |
| `local-kimi-code` | 本地 Agent | 预留（默认关闭） | 通用 CLI 适配器，探测本机 `kimi`；流式协议支持仍在规划中 |
| `api-openai-compat` | Direct API | 已实现 | OpenAI 兼容 `/chat/completions`（支持 DeepSeek / 通义千问 / OpenRouter 等自定义 Base URL） |
| `api-anthropic` | Direct API | 已实现 | Anthropic Claude `/v1/messages` 接口 |
| `api-gemini` | Direct API | 已实现 | Google Gemini `generateContent` 接口 |
| `api-image` | 独立生图 API | 已实现 | OpenAI 兼容 `/images/generations` 接口；默认主通道：`visual_generate` |
| `builtin-demo` | 离线兜底 | 已实现 | 内置本地推演与公开图库检索兜底，确保无网络或无外部模型时流程不中断 |

### 文档解析、资产入库与交付导出

| 场景 | 支持格式与上限 | 已知限制 |
| :--- | :--- | :--- |
| **Brief 导入** | `.txt` / `.md` / `.csv` / `.json`（5 MB）；`.docx` / `.pptx`（25 MB）；`.xlsx`（15 MB，每表前 80 行）；`.pdf`（25 MB）；`.png` / `.jpg` / `.jpeg` / `.webp` | PDF 仅内置基础文本流提取（最多 500 流 / 12,000 字），扫描件与图片附件仅归档至 `brief/` 供本地 Agent 直读，**不做内置 OCR** |
| **灵感与案例库** | 网页链接（自动抓标题/摘要/封面，SSRF 防护）；图片 `.png`/`.jpg`/`.jpeg`/`.gif`/`.webp`（10 MB，剪贴板 10–15 MB 自动转 WebP）；文档 `.pptx`/`.docx`/`.pdf`/`.xlsx`/`.txt`/`.md`（单文件入库上限 100 MB，批量最多 50 个）；纯文字便签 | 超过 5–25 MB 解析上限的文档仅归档原件、跳过自动提取；文档提取摘要截断保留前 6,000 字；本地文件按 SHA-256 内容寻址去重并归档至 `library/` |
| **交付物导出** | `.pptx`（16:9 宽屏，自动嵌入本地缓存参考图与演讲口播备注）；`.xlsx`（3 工作表，报价表含实时公式，倒排自动换算日期）；`.md`（全案策略与预算汇总） | 默认输出至当前项目 `exports/` 目录，支持在系统访达/资源管理器中一键定位 |

> [!WARNING]
> **本地凭据安全说明**：当前版本（`v0.1.0`）尚未接入 Electron `safeStorage`，在设置页选填的 Direct API Key 会随配置以明文 JSON 保存在本地 `ae-studio-data/workspace.json` 中。请勿将该数据目录同步至公开仓库或公共网盘。

---

## 快捷键

| 作用域 | macOS | Windows / Linux | 功能 |
| :--- | :--- | :--- | :--- |
| 全局 | `⌘K` | `Ctrl+K` | 打开命令面板（跳转项目 / 视图 / AI 动作 / 导出） |
| 全局 | `⌘N` | `Ctrl+N` | 新建线下活动项目 |
| 全局 | `⌘1` / `⌘2` / `⌘3` | `Ctrl+1` / `2` / `3` | 切换项目阶段（01 Brief / 02 策略 / 03 报价物料） |
| 全局 | `⌘\` | `Ctrl+\` | 折叠 / 展开左侧毛玻璃边栏 |
| 全局 | `⌘I` | `Ctrl+I` | 打开 / 收起右侧 Agent 协作者抽屉 |
| 全局 | `⌘,` | `Ctrl+,` | 打开 AI Agent 与模型路由设置 |
| 灵感库 | `⌘⇧N` / `⌘V` | `Ctrl+Shift+N` / `Ctrl+V` | 新增资产 / 剪贴板图片、文件或链接快速收录 |
| 灵感库 | `⌘F` 或 `/` / `↑` `↓` / `Space` | `Ctrl+F` 或 `/` / `↑` `↓` / `Space` | 聚焦检索 / 切换选中卡片 / 打开大图灯箱 |

---

## 开发与架构

<details>
<summary>构建、类型检查与常用开发命令</summary>

```bash
# 安装依赖
pnpm install

# 启动 Electron + Vite 开发模式（支持热更新）
pnpm dev

# 运行 Node + Web 双配置 TypeScript 严格类型检查
pnpm typecheck

# 类型检查 + 生产构建（输出至 out/）
pnpm build

# 预览已构建的 Electron 应用
pnpm start

# 修复不完整的 Electron 本地二进制
pnpm fix:electron
```

</details>

<details>
<summary>本地数据存储结构（ae-studio-data/）</summary>

所有业务数据均保存在本地 `app.getPath('userData')/ae-studio-data/`（当前源码运行下 macOS 默认为 `~/Library/Application Support/ae-studio/ae-studio-data/`，可在设置页底部查看实际路径）：

```text
ae-studio-data/
├── workspace.json                 # 客户档案、项目数据、资产索引与路由配置（原子写入）
├── library/
│   ├── media/                     # 跨项目灵感库图片与网页封面（SHA-256 去重）
│   └── files/                     # 跨项目灵感库文档原件
└── projects/
    └── <project-slug>/
        ├── .ae-context/           # 供本地 Agent 直读的上下文快照
        │   ├── client-brain.md    # 客户大脑档案
        │   ├── domain-preset.md   # 快闪 / 巡展 / 展会行业评估准则
        │   ├── aligned-brief.md   # 原始 Brief + 人机对齐结论 + 私域备注
        │   └── library-refs.md    # 关联到该项目及同客户/精选的灵感库资产摘要
        ├── brief/                 # 客户原始 Brief 附件原件
        ├── assets/                # 联网检索缓存的参考图与 AI 概念生图
        └── exports/               # 导出的 .pptx / .xlsx / .md 交付物
```

</details>

<details>
<summary>仓库目录结构与技术栈</summary>

| 层级 | 技术选型 |
| :--- | :--- |
| 桌面容器与构建 | Electron 35 · `electron-vite` 3 · Vite 6 · `pnpm` |
| 前端框架 | React 19 · TypeScript 5.7 · Zustand 5 |
| 样式与画布 | Tailwind CSS v4 · `lucide-react` · `@xyflow/react` 12 |
| 文档解析与导出 | `pptxgenjs` 3（`.pptx`）· `exceljs` 4（`.xlsx`）· Zod 3 |

```text
ae-studio/
├── docs/
│   ├── PRD.md                      # 产品需求文档
│   ├── ARCHITECTURE.md             # 系统架构与技术设计文档
│   └── screenshots/                # README 产品界面截图
├── scripts/
│   └── ensure-electron.mjs         # Electron 本地缓存二进制修复脚本
└── src/
    ├── shared/                     # 共享领域类型、Zod Schema、场景预设与 IPC 契约
    ├── preload/                    # contextBridge 受限暴露 window.aeStudio
    ├── main/                       # Electron 主进程（窗口/协议/存储/AI 路由/解析/检索/导出）
    └── renderer/src/               # React 桌面前端（projects/clients/brief/strategy/execution/library/settings）
```

</details>

---

## 设计文档与路线图

- **产品需求文档**：[docs/PRD.md](./docs/PRD.md)
- **系统架构设计**：[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)

### 后续演进方向

- **数据层加固**：API Key 接入 Electron `safeStorage` 加密，支持自定义数据根目录与 SQLite 持久化。
- **Agent 生态增强**：完善 `Claude Code` / `Kimi Code` 流式协议支持，增强 PDF / 图片 Brief 的多模态解析。
- **执行中枢拓展（V2）**：碎片信息转变更单、供应商比价、现场 Rundown & AV Cue 总控表与结案报告生成。
- **分发打包**：补充 `electron-builder` macOS（`.dmg`）与 Windows（`.exe`）安装包与签名构建流程。
