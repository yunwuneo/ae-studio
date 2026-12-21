import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  Bot,
  Check,
  Columns3,
  Eye,
  GitMerge,
  Layers,
  LayoutGrid,
  Megaphone,
  Network,
  Palette,
  Pencil,
  ShieldAlert,
  Sparkles,
  Star,
  Workflow
} from 'lucide-react'
import type { MindmapNodeItem, Project, SpatialZone, StrategyDirection } from '@shared/types'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

interface DirectionsPanelProps {
  project: Project
}

type ViewMode = 'focus' | 'compare'
type DetailTab = 'concept' | 'mechanics' | 'feasibility'

const ZONE_BAR_COLORS = [
  'bg-[#225d4e] dark:bg-emerald-500',
  'bg-[#3b7b68] dark:bg-emerald-600',
  'bg-[#5f9c89] dark:bg-teal-500',
  'bg-[#8db9aa] dark:bg-teal-600/80',
  'bg-[#b9d3c9] dark:bg-emerald-800'
]

function parseAreaWeight(ratio: string): number {
  const m = ratio.match(/(\d+(?:\.\d+)?)/)
  if (!m) return 1
  const val = Number(m[1])
  return Number.isFinite(val) && val > 0 ? val : 1
}

function splitTagPrefix(text: string): { tag?: string; body: string } {
  const m = text.match(/^【([^】]{1,12})】\s*(.+)$/)
  if (!m) return { body: text }
  return { tag: m[1], body: m[2] }
}

function getScoreBarClass(score: number): string {
  if (score >= 92) return 'bg-[#225d4e] dark:bg-emerald-400'
  if (score >= 85) return 'bg-teal-600 dark:bg-teal-400'
  return 'bg-amber-500'
}

function buildMindmapNodesForDirection(direction: StrategyDirection): MindmapNodeItem[] {
  const rootId = `node-root-${direction.id}`
  const insightId = `node-insight-${direction.id}`
  const zoneParentId = `node-zones-${direction.id}`
  const mechParentId = `node-mechs-${direction.id}`
  const viralParentId = `node-viral-${direction.id}`

  return [
    {
      id: rootId,
      parentId: null,
      category: 'root',
      title: direction.title,
      detail: `${direction.slogan} · ${direction.bigIdea}`,
      sourceDirectionId: direction.id,
      adopted: true
    },
    {
      id: insightId,
      parentId: rootId,
      category: 'insight',
      title: '核心洞察与视觉定调',
      detail: `${direction.insight}｜视觉：${direction.visualDirection}`,
      sourceDirectionId: direction.id,
      adopted: true
    },
    {
      id: zoneParentId,
      parentId: rootId,
      category: 'zone',
      title: '空间功能分区与造型',
      detail: `共 ${direction.spatialZones.length} 个分区`,
      sourceDirectionId: direction.id,
      adopted: true
    },
    ...direction.spatialZones.map((z, idx) => ({
      id: `node-zone-${direction.id}-${idx}`,
      parentId: zoneParentId,
      category: 'zone' as const,
      title: `${z.name} (${z.areaRatio})`,
      detail: `${z.purpose}｜视觉锚点：${z.keyVisualElement}｜工艺：${z.craftHint}`,
      sourceDirectionId: direction.id,
      costTag: idx === 0 ? '视觉核心' : '可控模块',
      adopted: true
    })),
    {
      id: mechParentId,
      parentId: rootId,
      category: 'mechanic',
      title: '体验动线与互动机制',
      detail: '引流 → 体验 → 转化闭环',
      sourceDirectionId: direction.id,
      adopted: true
    },
    ...direction.interactionMechanics.map((m, idx) => ({
      id: `node-mech-${direction.id}-${idx}`,
      parentId: mechParentId,
      category: 'mechanic' as const,
      title: `互动机制 0${idx + 1}`,
      detail: m,
      sourceDirectionId: direction.id,
      adopted: true
    })),
    {
      id: viralParentId,
      parentId: rootId,
      category: 'viral',
      title: '社交传播钩子 (UGC)',
      detail: '驱动小红书/朋友圈自然晒图',
      sourceDirectionId: direction.id,
      adopted: true
    },
    ...direction.viralHooks.map((h, idx) => ({
      id: `node-viral-${direction.id}-${idx}`,
      parentId: viralParentId,
      category: 'viral' as const,
      title: `传播钩子 0${idx + 1}`,
      detail: h,
      sourceDirectionId: direction.id,
      adopted: true
    }))
  ]
}

export const DirectionsPanel: React.FC<DirectionsPanelProps> = ({ project }) => {
  const {
    updateProject,
    setStrategySubView,
    openCopilotWithPrompt,
    runAgentTask,
    isAgentRunning,
    notify
  } = useWorkspaceStore()

  const strategies = project.strategies
  const primaryDir = strategies.find((s) => s.isPrimary) || strategies[0] || null

  const [viewMode, setViewMode] = useState<ViewMode>('focus')
  const [focusedId, setFocusedId] = useState<string | null>(primaryDir?.id ?? null)
  const [detailTab, setDetailTab] = useState<DetailTab>('concept')
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    const nextPrimary = project.strategies.find((s) => s.isPrimary) || project.strategies[0] || null
    setFocusedId(nextPrimary?.id ?? null)
    setDetailTab('concept')
    setEditing(false)
    setViewMode('focus')
  }, [project.id])

  const focused =
    strategies.find((s) => s.id === focusedId) || primaryDir || strategies[0] || null

  const patchDirection = (dirId: string, patch: Partial<StrategyDirection>): void => {
    void updateProject({
      ...project,
      strategies: project.strategies.map((s) => (s.id === dirId ? { ...s, ...patch } : s))
    })
  }

  const handleSelectPrimary = async (dir: StrategyDirection): Promise<void> => {
    const nextStrategies = project.strategies.map((s) => ({
      ...s,
      isPrimary: s.id === dir.id
    }))
    await updateProject({
      ...project,
      strategies: nextStrategies,
      mindmap: { nodes: buildMindmapNodesForDirection(dir) }
    })
    notify(`已将「${dir.title}」设为主推方案，并同步更新思维导图`, 'success')
  }

  const handleFuseToMindmap = async (dir: StrategyDirection): Promise<void> => {
    const root = project.mindmap.nodes.find((n) => n.parentId === null)
    if (!root) {
      await handleSelectPrimary(dir)
      setStrategySubView('mindmap')
      return
    }

    const fusionGroupId = `node-fuse-${dir.id}-${Date.now()}`
    const additions: MindmapNodeItem[] = [
      {
        id: fusionGroupId,
        parentId: root.id,
        category: 'mechanic',
        title: `融合自：${dir.label}`,
        detail: `${dir.title} · ${dir.slogan}`,
        sourceDirectionId: dir.id,
        costTag: '跨方案融合',
        adopted: true
      },
      ...dir.interactionMechanics.slice(0, 2).map((m, idx) => ({
        id: `${fusionGroupId}-m-${idx}`,
        parentId: fusionGroupId,
        category: 'mechanic' as const,
        title: `融合互动 0${idx + 1}`,
        detail: m,
        sourceDirectionId: dir.id,
        adopted: true
      })),
      ...dir.viralHooks.slice(0, 1).map((h, idx) => ({
        id: `${fusionGroupId}-v-${idx}`,
        parentId: fusionGroupId,
        category: 'viral' as const,
        title: '融合传播钩子',
        detail: h,
        sourceDirectionId: dir.id,
        adopted: true
      }))
    ]

    await updateProject({
      ...project,
      mindmap: { nodes: [...project.mindmap.nodes, ...additions] }
    })
    notify(`已将「${dir.label}」的核心互动与传播亮点融合进思维导图`, 'success')
    setStrategySubView('mindmap')
  }

  if (strategies.length === 0 || !focused) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 max-w-lg mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center mb-4">
          <Sparkles className="w-6 h-6" />
        </div>
        <h3 className="text-[17px] font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
          还没有生成策略创意方向
        </h3>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed mb-6">
          基于客户大脑与对齐后的 Brief，一次性产出 3 套差异化策略方向、思维导图、灵感参考与 PPT 提案大纲。
        </p>
        <button
          type="button"
          disabled={isAgentRunning}
          onClick={() => void runAgentTask({ projectId: project.id, capability: 'strategy_research' })}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[13.5px] font-medium shadow-xs transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          生成 3 套策略创意方案
        </button>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto px-6 py-5 bg-[#F7F7F5] dark:bg-[#141518] selectable">
      <div className="max-w-[1160px] mx-auto space-y-5">
        {/* Top Row: Clean Prompt + View Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
            <span>
              共 <strong className="font-semibold text-zinc-800 dark:text-zinc-100">{strategies.length}</strong> 套策略方向
            </span>
            <span className="opacity-40">·</span>
            <span>点击下方卡片切换审阅，选定主推后可进入导图深化</span>
          </div>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] text-[12px]">
            <button
              type="button"
              onClick={() => setViewMode('focus')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all ${
                viewMode === 'focus'
                  ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-medium shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              聚焦决策
            </button>
            <button
              type="button"
              onClick={() => setViewMode('compare')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all ${
                viewMode === 'compare'
                  ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-medium shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              并排速览
            </button>
          </div>
        </div>

        {viewMode === 'focus' ? (
          <>
            {/* 1. Compact, Scannable 3-Card Selector Strip */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {strategies.map((dir) => {
                const isSelected = dir.id === focused.id
                return (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => {
                      setFocusedId(dir.id)
                      setEditing(false)
                    }}
                    className={`group text-left rounded-2xl border p-4 transition-all flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'bg-white dark:bg-[#1E2027] border-[#225d4e] dark:border-emerald-400 ring-2 ring-[#225d4e]/15 dark:ring-emerald-400/20 shadow-sm'
                        : 'bg-white/75 dark:bg-[#1A1C21] border-black/[0.08] dark:border-white/[0.08] hover:border-[#225d4e]/45 hover:bg-white dark:hover:bg-[#1E2026]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium truncate ${
                          dir.isPrimary
                            ? 'bg-[#225d4e] text-white'
                            : 'bg-black/[0.055] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {dir.isPrimary && <Star className="w-2.5 h-2.5 fill-current shrink-0" />}
                        <span className="truncate">{dir.label}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 text-[11.5px] font-mono tabular-nums font-semibold text-zinc-600 dark:text-zinc-300 shrink-0">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${getScoreBarClass(dir.budgetFitScore)}`}
                        />
                        {dir.budgetFitScore}分
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3
                        className={`text-[14.5px] font-semibold leading-snug line-clamp-1 ${
                          isSelected
                            ? 'text-[#225d4e] dark:text-emerald-300'
                            : 'text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300'
                        }`}
                      >
                        {dir.title}
                      </h3>
                      <p className="text-[12px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                        {dir.positioningTag}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* 2. Focused Direction Workspace (Hero + Obvious Actions + 3 Clean Tabs) */}
            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden">
              {/* Hero Header + Always-Visible Interactive Action Bar */}
              <div className="p-6 border-b border-black/[0.06] dark:border-white/[0.07] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {focused.isPrimary ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#225d4e]/12 text-[#225d4e] dark:bg-emerald-500/18 dark:text-emerald-300">
                          <Check className="w-3 h-3" />
                          当前主推方案
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-black/[0.05] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300">
                          备选方向 · {focused.label}
                        </span>
                      )}
                      {editing ? (
                        <input
                          value={focused.positioningTag}
                          onChange={(e) =>
                            patchDirection(focused.id, { positioningTag: e.target.value })
                          }
                          className="px-2.5 py-0.5 rounded-md border border-black/12 dark:border-white/15 bg-zinc-50 dark:bg-[#141518] text-[12px] outline-none focus:border-[#225d4e]"
                        />
                      ) : (
                        <span className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                          {focused.positioningTag}
                        </span>
                      )}
                    </div>

                    {editing ? (
                      <div className="space-y-2 pt-1 max-w-2xl">
                        <input
                          value={focused.title}
                          onChange={(e) => patchDirection(focused.id, { title: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg border border-black/12 dark:border-white/15 bg-zinc-50 dark:bg-[#141518] text-[18px] font-semibold outline-none focus:border-[#225d4e]"
                        />
                        <input
                          value={focused.slogan}
                          onChange={(e) => patchDirection(focused.id, { slogan: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg border border-black/12 dark:border-white/15 bg-zinc-50 dark:bg-[#141518] text-[13.5px] text-[#225d4e] dark:text-emerald-300 outline-none focus:border-[#225d4e]"
                        />
                      </div>
                    ) : (
                      <>
                        <h2 className="text-[21px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 leading-snug">
                          {focused.title}
                        </h2>
                        {focused.slogan && (
                          <p className="text-[14px] font-medium text-[#225d4e] dark:text-emerald-400">
                            “{focused.slogan}”
                          </p>
                        )}
                      </>
                    )}

                    {focused.toneKeywords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {focused.toneKeywords.map((kw) => (
                          <span
                            key={kw}
                            className="px-2.5 py-0.5 rounded-md text-[11.5px] bg-zinc-100 dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Primary Interactive Action Cluster */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditing((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium border transition-colors ${
                        editing
                          ? 'bg-zinc-900 dark:bg-zinc-100 border-transparent text-white dark:text-zinc-900'
                          : 'border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#22242B] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/60'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      {editing ? '完成编辑' : '编辑文案'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openCopilotWithPrompt(`针对「${focused.title}」，请帮我优化：`)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#22242B] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/60 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      AI 微调
                    </button>

                    {!focused.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void handleFuseToMindmap(focused)}
                        title="把该方向的互动玩法与传播钩子融合进主推思维导图"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#22242B] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]/60 hover:text-[#225d4e] dark:hover:text-emerald-300 transition-colors"
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        融合亮点
                      </button>
                    )}

                    {focused.isPrimary ? (
                      <button
                        type="button"
                        onClick={() => setStrategySubView('mindmap')}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12.5px] font-medium shadow-xs transition-colors"
                      >
                        <Network className="w-3.5 h-3.5" />
                        去导图深化
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSelectPrimary(focused)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12.5px] font-medium shadow-xs transition-colors"
                      >
                        <Star className="w-3.5 h-3.5" />
                        设为主推方案
                      </button>
                    )}
                  </div>
                </div>

                {editing && (
                  <div className="rounded-lg bg-[#225d4e]/[0.06] dark:bg-emerald-500/10 border border-[#225d4e]/20 px-3.5 py-2 text-[12px] text-[#225d4e] dark:text-emerald-300 flex items-center justify-between">
                    <span>正在编辑「{focused.title}」文案，修改会实时自动保存。</span>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="font-semibold hover:underline"
                    >
                      退出编辑
                    </button>
                  </div>
                )}

                {/* Inner Content Tabs (Progressive Disclosure) */}
                <div className="flex items-center gap-1 pt-1">
                  {(
                    [
                      {
                        key: 'concept',
                        label: '核心创意与空间',
                        badge: `${focused.spatialZones.length} 分区`
                      },
                      {
                        key: 'mechanics',
                        label: '互动动线与传播',
                        badge: `${focused.interactionMechanics.length + focused.viralHooks.length} 项`
                      },
                      {
                        key: 'feasibility',
                        label: '预算与落地排雷',
                        badge: `${focused.budgetFitScore}分`
                      }
                    ] as const
                  ).map((tab) => {
                    const active = detailTab === tab.key
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setDetailTab(tab.key)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] transition-colors ${
                          active
                            ? 'bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 font-semibold'
                            : 'text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-zinc-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="text-[11px] font-mono opacity-75">{tab.badge}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Tab Body */}
              <div className="p-6">
                {detailTab === 'concept' && (
                  <div className="space-y-6">
                    {/* Big Idea + Insight */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-[#225d4e]/20 bg-[#225d4e]/[0.03] dark:bg-emerald-500/[0.06] p-5 space-y-2">
                        <div className="text-[12px] font-semibold text-[#225d4e] dark:text-emerald-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          核心创意（Big Idea）
                        </div>
                        {editing ? (
                          <textarea
                            rows={4}
                            value={focused.bigIdea}
                            onChange={(e) =>
                              patchDirection(focused.id, { bigIdea: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#141518] text-[13.5px] leading-relaxed outline-none focus:border-[#225d4e]"
                          />
                        ) : (
                          <p className="text-[14px] text-zinc-800 dark:text-zinc-100 leading-[1.8]">
                            {focused.bigIdea}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-white/[0.025] p-5 space-y-2">
                        <div className="text-[12px] font-semibold text-zinc-600 dark:text-zinc-300">
                          受众洞察
                        </div>
                        {editing ? (
                          <textarea
                            rows={4}
                            value={focused.insight}
                            onChange={(e) =>
                              patchDirection(focused.id, { insight: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#141518] text-[13.5px] leading-relaxed outline-none focus:border-[#225d4e]"
                          />
                        ) : (
                          <p className="text-[13.5px] text-zinc-600 dark:text-zinc-300 leading-[1.8]">
                            {focused.insight}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Visual & Material Direction */}
                    <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] p-4 space-y-1.5">
                      <div className="text-[12px] font-semibold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-[#225d4e] dark:text-emerald-400" />
                        视觉与材质定调
                      </div>
                      {editing ? (
                        <textarea
                          rows={2}
                          value={focused.visualDirection}
                          onChange={(e) =>
                            patchDirection(focused.id, { visualDirection: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-black/12 dark:border-white/15 bg-zinc-50 dark:bg-[#141518] text-[13px] leading-relaxed outline-none focus:border-[#225d4e]"
                        />
                      ) : (
                        <p className="text-[13.5px] text-zinc-700 dark:text-zinc-200 leading-[1.75]">
                          {focused.visualDirection}
                        </p>
                      )}
                    </div>

                    {/* Spatial Zones */}
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                          <LayoutGrid className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                          空间分区规划
                        </h3>
                        <span className="text-[12px] text-zinc-400 tabular-nums">
                          共 {focused.spatialZones.length} 个分区
                        </span>
                      </div>

                      <ZoneProportionBar zones={focused.spatialZones} />

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {focused.spatialZones.map((z, idx) => (
                          <div
                            key={z.id}
                            className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-white/[0.02] p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-5 h-5 rounded-md text-white text-[10.5px] font-mono font-semibold flex items-center justify-center shrink-0 ${
                                    ZONE_BAR_COLORS[idx % ZONE_BAR_COLORS.length]
                                  }`}
                                >
                                  0{idx + 1}
                                </span>
                                <span className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                  {z.name}
                                </span>
                              </div>
                              <span className="px-2 py-0.5 rounded-md bg-white dark:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.08] text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300 shrink-0">
                                {z.areaRatio}
                              </span>
                            </div>

                            <p className="text-[12.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                              {z.purpose}
                            </p>

                            {z.craftHint && (
                              <div className="text-[11.5px] text-[#225d4e] dark:text-emerald-300 bg-[#225d4e]/[0.06] dark:bg-emerald-500/10 rounded-lg px-2.5 py-1.5 leading-relaxed">
                                工艺参考：{z.craftHint}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === 'mechanics' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="space-y-3">
                      <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <Workflow className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                        体验动线与互动机制
                      </h3>
                      <ol className="space-y-2.5">
                        {focused.interactionMechanics.map((m, i) => {
                          const { tag, body } = splitTagPrefix(m)
                          return (
                            <li
                              key={i}
                              className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-white/[0.02] p-3.5 flex items-start gap-3 text-[13px] text-zinc-700 dark:text-zinc-200 leading-relaxed"
                            >
                              <span className="w-5 h-5 rounded-full bg-[#225d4e]/12 text-[#225d4e] dark:bg-emerald-500/18 dark:text-emerald-300 text-[11px] font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5">
                                {i + 1}
                              </span>
                              <div className="flex-1">
                                {tag && (
                                  <span className="inline-block mr-1.5 px-1.5 py-px rounded bg-black/[0.06] dark:bg-white/[0.1] text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
                                    {tag}
                                  </span>
                                )}
                                <span>{body}</span>
                              </div>
                            </li>
                          )
                        })}
                      </ol>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <Megaphone className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                        社交传播钩子（UGC）
                      </h3>
                      <ul className="space-y-2.5">
                        {focused.viralHooks.map((h, i) => (
                          <li
                            key={i}
                            className="rounded-xl bg-[#225d4e]/[0.045] dark:bg-emerald-500/[0.08] border border-[#225d4e]/15 px-4 py-3 text-[13px] text-zinc-800 dark:text-zinc-100 leading-relaxed"
                          >
                            {h}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {detailTab === 'feasibility' && (
                  <div className="space-y-5">
                    <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-white/[0.025] p-5 flex flex-wrap items-center gap-6">
                      <div className="w-36 shrink-0">
                        <div className="text-[11px] text-zinc-400">预算契合度</div>
                        <div className="text-[28px] font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 leading-tight mt-0.5">
                          {focused.budgetFitScore}
                          <span className="text-[13px] font-normal text-zinc-400">/100</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden mt-2">
                          <div
                            className={`h-full rounded-full ${getScoreBarClass(focused.budgetFitScore)}`}
                            style={{ width: `${focused.budgetFitScore}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex-1 min-w-[240px]">
                        {editing ? (
                          <textarea
                            rows={3}
                            value={focused.budgetFitComment}
                            onChange={(e) =>
                              patchDirection(focused.id, { budgetFitComment: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#141518] text-[13px] leading-relaxed outline-none focus:border-[#225d4e]"
                          />
                        ) : (
                          <p className="text-[13.5px] text-zinc-700 dark:text-zinc-200 leading-[1.75]">
                            {focused.budgetFitComment}
                          </p>
                        )}
                      </div>
                    </div>

                    {focused.feasibilityNotes.length > 0 && (
                      <div className="rounded-xl bg-amber-50/65 dark:bg-amber-950/20 border border-amber-500/25 p-5 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-amber-900 dark:text-amber-300">
                          <ShieldAlert className="w-4 h-4" />
                          AE 落地排雷提示
                        </div>
                        <ul className="space-y-1.5 text-[13px] text-amber-950/85 dark:text-amber-200/85 list-disc pl-5 leading-relaxed">
                          {focused.feasibilityNotes.map((n, idx) => (
                            <li key={idx}>{n}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={isAgentRunning}
                        onClick={() =>
                          void runAgentTask({
                            projectId: project.id,
                            capability: 'execution_plan',
                            directionId: focused.id
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[13px] font-medium shadow-xs transition-colors"
                      >
                        <Layers className="w-4 h-4" />
                        基于此方向拆解初始报价与物料
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          /* ==================== SECONDARY MODE: EXECUTIVE SIDE-BY-SIDE CARDS ==================== */
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {strategies.map((dir) => (
              <div
                key={dir.id}
                className={`rounded-2xl border bg-white dark:bg-[#1A1C21] flex flex-col overflow-hidden transition-shadow hover:shadow-md ${
                  dir.isPrimary
                    ? 'border-[#225d4e] dark:border-emerald-400/70 ring-1 ring-[#225d4e]/15'
                    : 'border-black/[0.08] dark:border-white/[0.09]'
                }`}
              >
                {/* Header + Immediate Visible Actions */}
                <div
                  className={`p-5 border-b border-black/[0.06] dark:border-white/[0.07] space-y-3 ${
                    dir.isPrimary ? 'bg-[#225d4e]/[0.04] dark:bg-emerald-500/[0.06]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        dir.isPrimary
                          ? 'bg-[#225d4e] text-white'
                          : 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {dir.isPrimary && <Star className="w-2.5 h-2.5 fill-current" />}
                      {dir.label}
                    </span>
                    <span className="text-[13px] font-bold font-mono tabular-nums text-zinc-800 dark:text-zinc-100">
                      {dir.budgetFitScore}
                      <span className="text-[11px] font-normal text-zinc-400">/100</span>
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[16px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                      {dir.title}
                    </h3>
                    {dir.slogan && (
                      <p className="text-[12.5px] font-medium text-[#225d4e] dark:text-emerald-400 mt-1">
                        “{dir.slogan}”
                      </p>
                    )}
                    <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 mt-1">
                      {dir.positioningTag}
                    </p>
                  </div>

                  {/* Actions Right Here Above The Fold */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {dir.isPrimary ? (
                      <button
                        type="button"
                        onClick={() => setStrategySubView('mindmap')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium transition-colors"
                      >
                        <Network className="w-3.5 h-3.5" />
                        导图深化
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSelectPrimary(dir)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium transition-colors"
                      >
                        设为主推
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setFocusedId(dir.id)
                        setDetailTab('concept')
                        setEditing(false)
                        setViewMode('focus')
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#23252C] hover:border-[#225d4e] text-[12px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                    >
                      查看完整方案
                    </button>

                    {!dir.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void handleFuseToMindmap(dir)}
                        title="融合互动与传播亮点到导图"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#23252C] hover:border-[#225d4e] text-[12px] text-zinc-600 dark:text-zinc-300 transition-colors"
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        融合
                      </button>
                    )}
                  </div>
                </div>

                {/* Distilled Key Differences (3 concise blocks, zero wall of text) */}
                <div className="p-5 flex-1 flex flex-col gap-4 text-[12.5px]">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-zinc-400">核心创意</div>
                    <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed line-clamp-3">
                      {dir.bigIdea}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {dir.toneKeywords.slice(0, 3).map((kw) => (
                        <span
                          key={kw}
                          className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-white/[0.07] text-[11px] text-zinc-600 dark:text-zinc-300"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span className="font-semibold">空间与互动</span>
                      <span className="tabular-nums">
                        {dir.spatialZones.length} 分区 · {dir.interactionMechanics.length} 互动
                      </span>
                    </div>
                    <ZoneProportionBar zones={dir.spatialZones} compact />
                    <div className="text-[12px] text-zinc-600 dark:text-zinc-300 line-clamp-2">
                      {dir.spatialZones.slice(0, 3).map((z) => z.name).join(' · ')}
                    </div>
                  </div>

                  <div className="mt-auto space-y-1.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div className="text-[11px] font-semibold text-zinc-400">预算与落地要点</div>
                    <div className="h-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${getScoreBarClass(dir.budgetFitScore)}`}
                        style={{ width: `${dir.budgetFitScore}%` }}
                      />
                    </div>
                    <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed line-clamp-2">
                      {dir.budgetFitComment || dir.feasibilityNotes[0] || '—'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const ZoneProportionBar: React.FC<{ zones: SpatialZone[]; compact?: boolean }> = ({
  zones,
  compact = false
}) => {
  if (zones.length === 0) return null
  const weights = zones.map((z) => parseAreaWeight(z.areaRatio))
  const total = weights.reduce((acc, w) => acc + w, 0) || 1

  return (
    <div
      className={`w-full flex gap-0.5 rounded-full overflow-hidden bg-black/[0.05] dark:bg-white/[0.08] ${
        compact ? 'h-1.5' : 'h-2'
      }`}
    >
      {zones.map((z, idx) => (
        <div
          key={z.id}
          title={`${z.name} (${z.areaRatio})`}
          className={`${ZONE_BAR_COLORS[idx % ZONE_BAR_COLORS.length]} transition-all`}
          style={{ width: `${(weights[idx] / total) * 100}%` }}
        />
      ))}
    </div>
  )
}
