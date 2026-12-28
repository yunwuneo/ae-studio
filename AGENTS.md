# AE Studio — 开发与协作规范（AGENTS.md）

本文档定义 **AE Studio** 项目的工程上下文、专属架构边界、构建验证约定，以及按需加载的在线通用规范与可选运维文档查询方式。所有参与本项目开发的 Agent 均须遵循本文档；涉及产品需求、架构设计与界面交互规范时，请参阅 `docs/PRD.md`、`docs/ARCHITECTURE.md` 与 `docs/UI_UX_GUIDELINES.md`。

---

## 1. 项目概览与专属技术栈

AE Studio 是面向线下活动广告 AE（快闪空间 / 路演巡展 / 小型展会）的 **Local-First 桌面 AI 工作空间**，macOS 原生体验优先（兼容 Windows）。

| 层级 | 本项目实际选型 |
|---|---|
| **桌面容器与构建** | Electron 35 · `electron-vite` 3 · Vite 6 · `pnpm` |
| **前端框架** | React 19 · TypeScript 5.7 |
| **样式与图标** | Tailwind CSS v4 · `lucide-react` · macOS HIG 视觉变量（明暗双主题） |
| **状态管理** | Zustand 5（`src/renderer/src/store/useWorkspaceStore.ts`） |
| **思维导图画布** | `@xyflow/react` 12 |
| **Office 解析与导出** | `pptxgenjs` 3（`.pptx`）· `exceljs` 4（`.xlsx`） |
| **结构化校验** | Zod 3（`src/shared/types.ts`） |
| **本地持久化** | 原子写入 JSON Store（`workspace.json`）+ 项目目录（`.ae-context/`、`brief/`、`assets/`、`exports/`） |

### 1.1 目录与进程边界

- `src/shared/`：主进程、Preload 与渲染进程共享的领域类型、Zod Schema（`types.ts`）、垂直场景预设（`presets.ts`）与类型安全 IPC 契约（`ipc.ts`）。
- `src/preload/`：通过 `contextBridge` 暴露受限的 `window.aeStudio` API，严禁在渲染进程直接暴露 Node.js 原生能力。
- `src/main/`：Electron 主进程（窗口与 `ae-asset://` 协议、IPC 注册、`storage/` 原子存储与 `.ae-context/` 同步、`ai/` 多能力路由与适配器、`parsers/` Brief 解析、`research/` 图库检索缓存、`export/` Office 与 Markdown 导出）。
- `src/renderer/src/`：React 前端应用（`components/` 全局壳层组件、`features/` 各业务模块：`projects` / `clients` / `brief` / `strategy` / `execution` / `library` / `settings`、`store/`、`styles/`）。
- `scripts/`：工程辅助脚本（如 `ensure-electron.mjs`）。
- `docs/`：`PRD.md` 与 `ARCHITECTURE.md`。

### 1.2 项目专属架构与安全约束

- **进程隔离与 IPC 契约**：严格维护 Electron 进程隔离（`contextIsolation`、`contextBridge`），所有跨进程通信必须通过 `src/shared/ipc.ts` 与 `src/preload/index.ts` 定义类型安全契约。
- **结构化输出与存储安全**：AI 结构化输出须遵守 `src/shared/types.ts` 的 Zod Schema 与容错归一化约束；涉及 AI Runtime 路由、本地存储格式（原子写入 / `.ae-context/`）或安全权限（`ae-asset://` 协议、凭据存储）变更时须进行严格评审。
- **界面与跨平台体验**：所有 UI 与交互改动必须严格遵守 [`docs/UI_UX_GUIDELINES.md`](docs/UI_UX_GUIDELINES.md)（Agent-First 落地页、一屏锁死布局、唯一 Primary CTA、反“万物皆卡片”、右侧抽屉渐进式披露、视觉去 AI 味红线与 `tabular-nums`），保持 macOS HIG 原生质感，兼顾浅色/深色主题与 Windows 兼容。

### 1.3 常用开发与验证命令

```bash
pnpm install        # 安装依赖
pnpm dev            # 启动 Electron + Vite 开发模式
pnpm typecheck      # 运行 Node + Web 双配置 TypeScript 严格类型检查
pnpm build          # 类型检查 + 生产构建（输出至 out/）
pnpm start          # 预览已构建的 Electron 应用
pnpm fix:electron   # 若首次安装 Electron 二进制不完整时一键修复
```

> 注：当前仓库尚未内置独立的自动化单测运行器（如 Vitest/Playwright）；提交改动前至少须保证 `pnpm typecheck` 与 `pnpm build` 通过，如需新增测试框架或测试脚本须先与指挥官/用户确认。

---

## 2. 公开开发与协作规范（Online Skills，按需加载）

本项目遵循公开 `skills` 仓库的以下通用规范。**不要将规范全文抄录进本文件**，而是在触发对应场景时通过 HTTP 客户端直接拉取原文（Linux/macOS 使用 `curl -fsSL`，Windows PowerShell 必须使用 `curl.exe -fsSL`；**禁止用网页搜索摘要代替原文**）：

- **多代理协作与模型路由规范**：`https://raw.githubusercontent.com/yunwuneo/skills/refs/heads/main/dev/sub-agents/SKILLS.md`
  - *触发时机*：主会话在首次派发子代理或规划多代理协作前，拉取一次原文并按其角色路由与验收规范执行；若子代理运行在无网络沙箱中，由主会话在任务书中传递所需规则片段。
- **README 撰写与截图验收规范**：`https://raw.githubusercontent.com/yunwuneo/skills/refs/heads/main/dev/readme/SKILLS.md`
  - *触发时机*：仅在编写、重构或审查 `README.md` 及截图时拉取原文。

### 优先级与容错

- **优先级**：本文档第 1 节保留的 AE Studio 专属技术栈、目录边界、构建命令与安全约定，优先级高于通用 Online Skills。
- **网络容错**：若因网络原因拉取失败，应明确向用户说明，**禁止**凭记忆臆造模型路由规则或规范细节。

---

## 3. 跨服务器运维文档查询（Server Docs API，可选能力）

仅当当前环境同时配置了 `SERVER_DOCS_API_URL` 与 `SERVER_DOCS_API_TOKEN`（来自系统环境变量或被 `.gitignore` 忽略的本地 `.env`）时，才在开发、部署、联调或排障需要核实服务器架构、端口占用、反代域名、FRP/Tailscale 拓扑或已有服务路径时按需查询运维文档中心，**禁止猜测未核实的服务器配置**。

### 3.1 缺省静默跳过（强制）

- 若环境变量与本地 `.env` 中均未同时配置 `SERVER_DOCS_API_URL` 与 `SERVER_DOCS_API_TOKEN`，**直接忽略并静默跳过本能力**，仅基于仓库本地文件工作，不要向协作者或外部用户索要凭据。
- 仅当用户明确要求针对私有服务器执行部署、运维或发布操作且缺少凭据时，才提示用户补充配置。

### 3.2 鉴权与安全红线（强制）

- **严禁**使用文件读取工具（如 `read_file` / `cat`）查看 `.env` 内容并将其输出到上下文或命令行中。
- 应通过单条命令在进程内部静默加载 `.env` 并传递 `Authorization: Bearer` 请求头（例如使用 `curl.exe` 的临时配置 / stdin `-K -` 或脚本内存变量），**严禁**将 Token 硬编码、写入受版本控制的文件、打印到日志或回复内容中。
- **只读原则**：该 API 仅用于 `GET` 只读查询（不含任何密钥/凭据），仅获取架构与配置基线。

### 3.3 按需检索方式（避免全量拉取，对参数做 URL 编码）

> Windows PowerShell 注意使用 `curl.exe`（不要用 PowerShell 的 `curl` 别名），且不要使用 bash 风格的行尾 `\` 续行。

1. **定位文件列表**（可选 `prefix` 过滤，如 `servers/`、`docs/`）：
   `GET <SERVER_DOCS_API_URL>/files?prefix=servers/`
2. **关键词检索**（查询端口、域名、服务名等，支持 `prefix` 与 `limit`）：
   `GET <SERVER_DOCS_API_URL>/search?q=<keyword>`
3. **读取指定文档**（加 `raw=true` 直接获取 Markdown 原文）：
   `GET <SERVER_DOCS_API_URL>/file?path=docs/topology.md&raw=true`

### 3.4 常用入口索引

- `README.md`：全量服务器资产总表与导航
- `docs/topology.md`：跨主机网络与流量拓扑（Tailscale/Headscale、FRP、反代）
- `docs/conventions.md`：目录规范、端口规划与安全约定
- `servers/<host>/`：单机基线、服务端口清单（`services.md`）与入口路由（`ingress.md`）
