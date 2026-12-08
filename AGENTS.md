# AE Studio — 开发与多代理协作规范（AGENTS.md）

本文档定义 **AE Studio** 项目的工程上下文、架构边界，以及主会话指挥官与各子代理的角色分工、模型路由与标准开发工作流。所有参与本项目开发的 Agent 均须遵循本文档；涉及产品需求与详细架构设计时，请参阅 `docs/PRD.md` 与 `docs/ARCHITECTURE.md`。

---

## 1. 项目概览与实际技术栈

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

### 1.2 常用开发与验证命令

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

## 2. 角色分工与模型路由表

| 角色 | 适用任务范围 | 指定 Provider / Model / 参数 | 降级策略 |
|---|---|---|---|
| **指挥官（Coordinator）** | 需求对齐、任务拆解、进度统筹、汇总验收、最终决策 | 主会话模型 | — |
| **代码审查 / 架构评审子代理** | 架构方案评审、关键技术选型把关、阶段代码 Review、安全性与进程/IPC 边界检查 | **Google Antigravity** / `gemini-4-neon` (`thought_level: "extra"`) | 当 Gemini 4 Neon 不可用时，降级至 **Codex** / `gpt-6.2-sol` (`reasoningEffort: "high"`) |
| **UI/UX 设计子代理** | 全部 UI/UX 视觉设计、macOS HIG 布局规范、交互动效、组件设计与界面走查 | **Google Antigravity** / `claude-opus-5-5` (`thought_level: "high"`) | 当 Claude Opus 5.5 不可用时，降级至 **Google Antigravity** / `gemini-4-neon` (`thought_level: "xhigh"`) |
| **测试与排错子代理** | 单元/集成测试编写与执行、TypeScript 类型检查与构建排错、运行时 Bug 定位与修复验证 | **Codex** / `gpt-6.2-sol` (`reasoningEffort: "high"`) | 若目标环境无 `gpt-6.2-sol`，须先向用户确认替代模型后再派发，不得静默切换 |
| **简单检索与总结子代理** | 文档/依赖/API 资料检索、目录巡检、信息整理与摘要 | **Google Antigravity** / `gemini-4-hydrogen` (`thought_level: "high"`) | — |
| **实现子代理（Implementation）** | Electron 主进程/Preload/IPC 模块、Shared Schema 与 React 前端页面/组件编码 | **Codex** / `gpt-6.2-sol` (`reasoningEffort: "xhigh"`) | — |

### 2.1 运行时参数映射与能力探测

指挥官在**每个新会话首次派发子代理前**，必须先调用 `orchestrator_capabilities` 核实当前可用 Provider 实例与参数枚举：

- **Google Antigravity**（`driverKind: "antigravity"`，通常 `providerInstanceId: "antigravity"`）：
  - `gemini-4-neon`：`thought_level` 实际支持枚举为 `low | medium | high | xhigh`；规则表中的 `thought_level: "extra"` 映射到最高档 **`thought_level: "xhigh"`**。
  - `claude-opus-5-5`：`thought_level: "high"`。
  - `gemini-4-hydrogen`：`thought_level: "high"`。
- **Codex**（`driverKind: "codex"`，以 `orchestrator_capabilities` 中启用的实例为准，例如 `codex_cliproxyapi`）：
  - `gpt-6.2-sol`：参数键名为 **`reasoningEffort`**（枚举 `low | medium | high | xhigh | max | ultra`）。降级策略中涉及 Codex 的高推理档位统一映射为 **`reasoningEffort: "high"`**。

### 2.2 降级与模型不可用处理原则

1. 仅在明确定义降级策略的角色上，允许按表执行对应降级，并在向用户汇报进度时注明已触发降级及原因。
2. **严禁静默切换**：
   - **测试与排错子代理**在目标环境缺少 `gpt-6.2-sol` 时，必须暂停派发并向用户确认替代模型。
   - 其余未配置降级策略的角色（**简单检索与总结子代理**、**实现子代理**）若指定 Provider/模型不可用，同样不得擅自替换，须立即向用户说明并等待确认。

---

## 3. 指挥官（Coordinator）职责与调度规则

1. **只做统筹与把关，不越俎代庖**：
   - 需求澄清、架构决策、任务拆解、子代理调度、结果验收由指挥官主导。
   - 具体的代码实现、UI/UX 设计、大范围调研、测试与构建排错必须派发给对应子代理执行。
   - **例外**：代码审查后的极小规模返工（如几行显而易见的笔误、格式或小边界修复）以及快速单文件确认，指挥官可直接完成，避免无谓的派发往返。
2. **自包含任务书（Task Brief）**：
   - 通过 `delegate_task` 派发的子代理不继承父会话上下文，指挥官必须在 `task` 中完整交代：任务目标、涉及文件路径、架构/风格约束、明确验收标准及要求返回的信息结构。
3. **并行与工作区隔离**：
   - 互不冲突的只读调研、设计、审查任务可并行派发（`isolation: "shared"`）。
   - 多路并行编码若可能触及重叠文件，使用 `isolation: "worktree"` 隔离；单路顺序实现使用 `isolation: "shared"`。
   - 等待异步子代理完成时禁止轮询，遵循系统唤醒通知。
4. **独立复查**：
   - 每一轮新的代码审查或复查必须发起新的 `delegate_task`（附带改动摘要与关注点），不复用旧的审查会话继续追问。

---

## 4. 标准开发工作流（SOP）

1. **需求对齐与前置调研**
   - 指挥官与用户明确需求、范围与验收标准。
   - 需查阅依赖文档、代码结构或外部 API 资料时，派发 **简单检索与总结子代理**。
2. **方案与设计先行**
   - 涉及核心架构、主进程 / Preload / 渲染进程 IPC 边界、AI Runtime 路由与 Zod Schema 契约、本地存储格式或安全权限（如 `contextIsolation`、`ae-asset://` 协议、凭据存储）变更时，先派发 **代码审查 / 架构评审子代理** 评审技术方案。
   - 涉及前端界面、macOS 原生视觉交互、组件设计或样式规范时，先派发 **UI/UX 设计子代理** 输出设计方案。
3. **编码实现**
   - 指挥官拆分任务后派发 **实现子代理** 进行 Electron 主进程（`src/main`）、Preload（`src/preload`）、共享契约（`src/shared`）与 React 前端（`src/renderer`）编码。
4. **测试与排错**
   - 派发 **测试与排错子代理** 运行 `pnpm typecheck`、`pnpm build` 及相关测试脚本，定位编译、类型或运行时问题并验证修复。
5. **审查与走查**
   - 关键里程碑或较大改动完成后，派发 **代码审查 / 架构评审子代理** 进行代码 Review、安全性与边界检查。
   - UI 改动完成后，由 **UI/UX 设计子代理** 进行界面走查。
6. **汇总验收**
   - 指挥官汇总各方结论，确认类型检查、构建与验证均通过后向用户交付结果。

---

## 5. 子代理执行规范

所有被派发的子代理必须遵守以下约束：

- **禁止二次派发**：子代理独立完成自身职责，除非任务书明确授权，否则不得自行再启动子代理。
- **遵循项目架构边界**（详见 `docs/ARCHITECTURE.md` 与 `docs/PRD.md`）：
  - 严格维护 Electron 进程隔离，所有跨进程通信通过 `src/shared/ipc.ts` 与 `src/preload/index.ts` 定义类型安全契约。
  - AI 结构化输出须遵守 `src/shared/types.ts` 的 Zod Schema 与容错归一化约束。
  - 前端界面保持 macOS HIG 原生质感，兼顾浅色/深色主题与 Windows 兼容。
- **结构化回报**：完成任务后须清晰报告：
  1. 结论 / 改动文件清单；
  2. 关键实现或分析依据；
  3. 已运行的验证命令与结果（或明确说明未运行的验证及原因）；
  4. 风险、边界问题或需指挥官决策的事项。
