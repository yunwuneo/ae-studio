# AE Studio — 客策一体 AI 工作空间

面向线下活动广告 AE（聚焦 **快闪 Pop-up、路演巡展、小型展会参展商**）的个人超级桌面工作台。采用 **macOS 原生设计优先**（同时兼容 Windows），**Local-First 本地数据存储**，**优先接入本机 AI Agent（Google Antigravity、OpenAI Codex 等）**，并以 Direct API 与独立生图模型作为后备和专用通道。

## 设计文档

- 产品需求文档：[docs/PRD.md](./docs/PRD.md)
- 系统架构与技术设计：[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)

## 核心功能骨架（V1 MVP）

1. **客户大脑（Client Hub）**：沉淀品牌调性、视觉关键词、关键决策人审美偏好与绝对红线，自动同步为项目 `.ae-context/client-brain.md` 供本地 Agent 直接读取。
2. **01 Brief 拆解与人机对齐**：导入或粘贴客户原始 Brief，AI 自动识别隐含诉求与缺口，生成可交互对齐问答卡片，支持补充 AE 私下掌握的客户上下文。
3. **02 多套策略创意工坊**：
   - **多方向对比**：并行生成 3 套差异化策略方向，支持切换主推或跨方案分支融合。
   - **交互式思维导图（React Flow）**：可视化编辑策略树，支持节点级 AI 局部深化与降本替换。
   - **灵感与案例参考板**：分类管理线下空间/门头/互动/灯光参考与网络案例，沉淀至个人资产库。
   - **PPT 提案大纲与导出**：Keynote 风格逐页预览与编辑，一键导出可编辑 `.pptx`。
   - **结构化文字大纲**：一键复制发微信/邮件对焦，支持导出 `.md`。
4. **03 初始落地框架**：基于主推策略一键拆解 **初始报价估算表（自动对比预算红线）**、**初始点位物料清单** 与 **初步倒排框架**，支持一键导出多 Sheet `.xlsx`。
5. **AI 本地 Agent 与能力路由**：自动探测本机 `Antigravity` / `Codex`（预留 `Claude Code` / `Kimi Code`），支持按 5 种任务用途独立配置主通道、降级后备与生图专用通道。

## 本地运行与构建

```bash
pnpm install
pnpm dev      # 启动 macOS / Windows 桌面客户端开发模式
pnpm build    # TypeScript 严格类型检查 + Electron 生产构建
```
