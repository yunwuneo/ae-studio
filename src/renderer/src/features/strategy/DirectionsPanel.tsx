import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  GitMerge,
  Layers,
  LayoutGrid,
  Megaphone,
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

function shortDirectionLabel(label: string, idx: number): string {
  const m = label.match(/^(方向\s*[A-Za-z0-9]+)/)
  return m ? m[1] : `方向 ${String.fromCharCode(65 + idx)}`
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
  const { updateProject, setStrategySubView, runAgentTask, isAgentRunning, notify } =
    useWorkspaceStore()
  const [detailId, setDetailId] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    setDetailId(null)
    setEditing(false)
  }, [project.id])

  useEffect(() => {
    if (!detailId) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      setEditing(false)
      setDetailId(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [detailId])

  const strategies = project.strategies
  const detailDirection = detailId ? strategies.find((s) => s.id === detailId) || null : null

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
    notify(`已将「${dir.title}」设为主推方向并同步刷新思维导图`, 'success')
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
    notify(`已将「${dir.label}」的核心亮点分支融合进当前思维导图`, 'success')
    setStrategySubView('mindmap')
  }

  const handleOpenDetail = (dirId: string): void => {
    if (window.getSelection()?.toString().trim()) return
    setEditing(false)
    setDetailId(dirId)
  }

  if (strategies.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 max-w-lg mx-auto">
        <Sparkles className="w-10 h-10 text-[#225d4e] dark:text-emerald-400 opacity-60 mb-3" />
        <h3 className="text-[16px] font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5">
          尚未生成策略创意方案
        </h3>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed mb-5">
          点击下方按钮，本地 Agent 将结合客户大脑、对齐后的 Brief 与联网案例调研，一次性产出 3 套差异化策略方向、可编辑思维导图、灵感参考板与 PPT 提案大纲。
        </p>
        <button
          type="button"
          disabled={isAgentRunning}
          onClick={() => void runAgentTask({ projectId: project.id, capability: 'strategy_research' })}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[13px] font-medium shadow-xs"
        >
          <Sparkles className="w-4 h-4" />
          启动 Agent 生成多套策略创意
        </button>
      </div>
    )
  }

  /* ==================== VIEW 2: FULL-PAGE DIRECTION DETAIL ==================== */
  if (detailDirection) {
    return (
      <DirectionDetailView
        direction={detailDirection}
        allDirections={strategies}
        editing={editing}
        isAgentRunning={isAgentRunning}
        onToggleEditing={() => setEditing((v) => !v)}
        onBack={() => {
          setEditing(false)
          setDetailId(null)
        }}
        onSwitchDirection={(id) => {
          setEditing(false)
          setDetailId(id)
        }}
        onPatch={(patch) => patchDirection(detailDirection.id, patch)}
        onSelectPrimary={() => void handleSelectPrimary(detailDirection)}
        onFuse={() => void handleFuseToMindmap(detailDirection)}
        onGoMindmap={() => setStrategySubView('mindmap')}
        onRunExecution={() =>
          void runAgentTask({
            projectId: project.id,
            capability: 'execution_plan',
            directionId: detailDirection.id
          })
        }
      />
    )
  }

  /* ==================== VIEW 1: HORIZONTAL COMPARISON MATRIX ==================== */
  const primaryDir = strategies.find((s) => s.isPrimary) || strategies[0]
  const minTableWidth = Math.max(600, 112 + strategies.length * 228)

  return (
    <div className="h-full overflow-y-auto px-6 py-4 bg-[#F8F8F6] dark:bg-[#141518] selectable">
      <div className="max-w-[1320px] mx-auto space-y-3.5">
        {/* Matrix Guide Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <p className="text-zinc-500 dark:text-zinc-400">
            横向对比 <strong className="font-semibold text-zinc-800 dark:text-zinc-100">{strategies.length}</strong> 套方向的关键维度，点击任意方案标题或「查看详情」进入整页阅读与编辑
          </p>
          {primaryDir && (
            <button
              type="button"
              onClick={() => handleOpenDetail(primaryDir.id)}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#225d4e] dark:text-emerald-300 hover:underline whitespace-nowrap"
            >
              直接查看主推详情
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Aligned Horizontal Comparison Table */}
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] shadow-[0_1px_6px_rgba(0,0,0,0.03)] overflow-x-auto">
          <table
            className="w-full table-fixed border-collapse text-left"
            style={{ minWidth: `${minTableWidth}px` }}
          >
            <colgroup>
              <col className="w-[108px]" />
              {strategies.map((dir) => (
                <col key={dir.id} />
              ))}
            </colgroup>

            {/* Direction Column Headers */}
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.09]">
                <th className="p-4 align-bottom bg-zinc-50/75 dark:bg-white/[0.02] border-r border-black/[0.06] dark:border-white/[0.07]">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    对比维度
                  </span>
                </th>
                {strategies.map((dir) => (
                  <th
                    key={dir.id}
                    onClick={() => handleOpenDetail(dir.id)}
                    className={`group cursor-pointer p-4 align-top font-normal border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] transition-colors ${
                      dir.isPrimary
                        ? 'bg-[#225d4e]/[0.05] dark:bg-emerald-500/[0.08] border-t-2 border-t-[#225d4e] dark:border-t-emerald-400 hover:bg-[#225d4e]/[0.08]'
                        : 'bg-zinc-50/40 dark:bg-white/[0.015] hover:bg-zinc-50 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold truncate ${
                          dir.isPrimary
                            ? 'bg-[#225d4e] text-white'
                            : 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {dir.isPrimary && <Star className="w-2.5 h-2.5 fill-current shrink-0" />}
                        <span className="truncate">{dir.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-zinc-400 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 shrink-0 transition-colors">
                        详情
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </div>

                    <h3 className="text-[14.5px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug line-clamp-2 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 transition-colors">
                      {dir.title}
                    </h3>

                    {dir.slogan && (
                      <div className="text-[12px] text-[#225d4e] dark:text-emerald-400 font-medium mt-1 line-clamp-1">
                        “{dir.slogan}”
                      </div>
                    )}

                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-1">
                      {dir.positioningTag}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07] text-[12px]">
              {/* Row 1: Budget Fit Score */}
              <tr>
                <RowLabel label="预算契合" />
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    className={`px-4 py-3 align-top border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.02] dark:bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 mb-1.5">
                      <span className="text-[15px] font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                        {dir.budgetFitScore}
                        <span className="text-[10.5px] font-normal text-zinc-400">/100</span>
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getScoreBarClass(dir.budgetFitScore)}`}
                          style={{ width: `${dir.budgetFitScore}%` }}
                        />
                      </div>
                    </div>
                    <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed line-clamp-2">
                      {dir.budgetFitComment || '—'}
                    </p>
                  </td>
                ))}
              </tr>

              {/* Row 2: Tone Keywords */}
              <tr>
                <RowLabel label="调性标签" />
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    className={`px-4 py-3 align-top border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.02] dark:bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {dir.toneKeywords.slice(0, 4).map((kw) => (
                        <span
                          key={kw}
                          className={`px-2 py-0.5 rounded-md text-[11px] ${
                            dir.isPrimary
                              ? 'bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 font-medium'
                              : 'bg-black/[0.045] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {kw}
                        </span>
                      ))}
                      {dir.toneKeywords.length > 4 && (
                        <span className="px-1.5 py-0.5 text-[10.5px] text-zinc-400">
                          +{dir.toneKeywords.length - 4}
                        </span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>

              {/* Row 3: Big Idea Key Takeaway */}
              <tr>
                <RowLabel label="核心创意" sub="Big Idea" />
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    onClick={() => handleOpenDetail(dir.id)}
                    className={`cursor-pointer px-4 py-3 align-top border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.02] dark:bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    <p className="text-[12.5px] text-zinc-800 dark:text-zinc-100 leading-[1.65] line-clamp-3">
                      {dir.bigIdea}
                    </p>
                  </td>
                ))}
              </tr>

              {/* Row 4: Audience Insight Key Takeaway */}
              <tr>
                <RowLabel label="受众洞察" />
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    onClick={() => handleOpenDetail(dir.id)}
                    className={`cursor-pointer px-4 py-3 align-top border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.02] dark:bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    <p className="text-zinc-600 dark:text-zinc-300 leading-[1.62] line-clamp-3">
                      {dir.insight}
                    </p>
                  </td>
                ))}
              </tr>

              {/* Row 5: Visual & Material Direction */}
              <tr>
                <RowLabel label="视觉材质" />
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    onClick={() => handleOpenDetail(dir.id)}
                    className={`cursor-pointer px-4 py-3 align-top border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.02] dark:bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    <p className="text-zinc-600 dark:text-zinc-300 leading-[1.6] line-clamp-2">
                      {dir.visualDirection}
                    </p>
                  </td>
                ))}
              </tr>

              {/* Row 6: Spatial Zones Compact Overview + Area Bar */}
              <tr>
                <RowLabel label="空间分区" />
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    className={`px-4 py-3 align-top border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] space-y-2 ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.02] dark:bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    <ZoneProportionBar zones={dir.spatialZones} compact />
                    <div className="space-y-1">
                      {dir.spatialZones.slice(0, 4).map((z, zi) => (
                        <div
                          key={z.id}
                          className="flex items-center justify-between gap-2 text-[11.5px]"
                        >
                          <span className="flex items-center gap-1.5 min-w-0 text-zinc-700 dark:text-zinc-200">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                ZONE_BAR_COLORS[zi % ZONE_BAR_COLORS.length]
                              }`}
                            />
                            <span className="truncate">{z.name}</span>
                          </span>
                          <span className="font-mono text-[10.5px] text-zinc-400 shrink-0 tabular-nums">
                            {z.areaRatio}
                          </span>
                        </div>
                      ))}
                      {dir.spatialZones.length > 4 && (
                        <div className="text-[10.5px] text-zinc-400 pl-3">
                          +{dir.spatialZones.length - 4} 个分区，进详情查看
                        </div>
                      )}
                    </div>
                  </td>
                ))}
              </tr>

              {/* Row 7: Key Mechanics & Viral Hooks */}
              <tr>
                <RowLabel label="互动传播" />
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    className={`px-4 py-3 align-top border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] space-y-1.5 ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.02] dark:bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    {dir.interactionMechanics.slice(0, 2).map((m, i) => {
                      const { tag, body } = splitTagPrefix(m)
                      return (
                        <div key={`m-${i}`} className="text-[11.5px] text-zinc-600 dark:text-zinc-300 line-clamp-1">
                          {tag && (
                            <span className="inline-block mr-1 px-1 py-px rounded bg-black/[0.05] dark:bg-white/[0.08] text-[10px] font-medium text-zinc-700 dark:text-zinc-200">
                              {tag}
                            </span>
                          )}
                          {body}
                        </div>
                      )
                    })}
                    {dir.viralHooks.slice(0, 1).map((h, i) => (
                      <div
                        key={`h-${i}`}
                        className="text-[11.5px] text-[#225d4e] dark:text-emerald-300 line-clamp-1"
                      >
                        <span className="inline-block mr-1 px-1 py-px rounded bg-[#225d4e]/10 text-[10px] font-medium">
                          UGC
                        </span>
                        {h}
                      </div>
                    ))}
                    <div className="text-[10.5px] text-zinc-400 pt-0.5 tabular-nums">
                      共 {dir.interactionMechanics.length} 项互动 · {dir.viralHooks.length} 个传播钩子
                    </div>
                  </td>
                ))}
              </tr>

              {/* Row 8: Feasibility Highlight */}
              <tr>
                <RowLabel label="落地排雷" />
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    className={`px-4 py-3 align-top border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.02] dark:bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    {dir.feasibilityNotes.length > 0 ? (
                      <div className="space-y-1">
                        <p className="text-[11.5px] text-amber-800/90 dark:text-amber-200/85 leading-relaxed line-clamp-2">
                          {dir.feasibilityNotes[0]}
                        </p>
                        {dir.feasibilityNotes.length > 1 && (
                          <span className="inline-block text-[10.5px] text-amber-700/70 dark:text-amber-300/70 tabular-nums">
                            另含 {dir.feasibilityNotes.length - 1} 条排雷提示
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>

            {/* Action Footer Row */}
            <tfoot>
              <tr className="border-t border-black/[0.08] dark:border-white/[0.09] bg-zinc-50/75 dark:bg-white/[0.02]">
                <td className="px-4 py-3 border-r border-black/[0.06] dark:border-white/[0.07] text-[11px] font-medium text-zinc-400">
                  快捷操作
                </td>
                {strategies.map((dir) => (
                  <td
                    key={dir.id}
                    className={`px-4 py-3 border-r last:border-r-0 border-black/[0.06] dark:border-white/[0.07] ${
                      dir.isPrimary ? 'bg-[#225d4e]/[0.04] dark:bg-emerald-500/[0.06]' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenDetail(dir.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#23252C] border border-black/[0.1] dark:border-white/[0.12] hover:border-[#225d4e] hover:text-[#225d4e] dark:hover:text-emerald-300 text-[11.5px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        查看详情
                      </button>

                      {dir.isPrimary ? (
                        <button
                          type="button"
                          onClick={() => setStrategySubView('mindmap')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[11.5px] font-medium transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          导图深化
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleSelectPrimary(dir)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#225d4e]/10 hover:bg-[#225d4e]/18 text-[#225d4e] dark:text-emerald-300 text-[11.5px] font-medium transition-colors whitespace-nowrap"
                          >
                            设为主推
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleFuseToMindmap(dir)}
                            title="将本方案的互动玩法与传播钩子融合进主思维导图"
                            className="p-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] text-zinc-500 hover:text-[#225d4e] hover:border-[#225d4e]/50 transition-colors"
                          >
                            <GitMerge className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={isAgentRunning}
                        onClick={() =>
                          void runAgentTask({
                            projectId: project.id,
                            capability: 'execution_plan',
                            directionId: dir.id
                          })
                        }
                        title="按此方向拆解初始报价与物料点位"
                        className="p-1.5 rounded-lg border border-black/[0.09] dark:border-white/[0.11] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.04] disabled:opacity-40 transition-colors"
                      >
                        <Layers className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  )
}

const RowLabel: React.FC<{ label: string; sub?: string }> = ({ label, sub }) => (
  <td className="px-4 py-3 align-top bg-zinc-50/65 dark:bg-white/[0.02] border-r border-black/[0.06] dark:border-white/[0.07]">
    <div className="text-[11.5px] font-semibold text-zinc-600 dark:text-zinc-300">{label}</div>
    {sub && <div className="text-[10px] text-zinc-400 mt-0.5">{sub}</div>}
  </td>
)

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
        compact ? 'h-1.5' : 'h-2.5'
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

interface DirectionDetailViewProps {
  direction: StrategyDirection
  allDirections: StrategyDirection[]
  editing: boolean
  isAgentRunning: boolean
  onToggleEditing: () => void
  onBack: () => void
  onSwitchDirection: (id: string) => void
  onPatch: (patch: Partial<StrategyDirection>) => void
  onSelectPrimary: () => void
  onFuse: () => void
  onGoMindmap: () => void
  onRunExecution: () => void
}

const DirectionDetailView: React.FC<DirectionDetailViewProps> = ({
  direction,
  allDirections,
  editing,
  isAgentRunning,
  onToggleEditing,
  onBack,
  onSwitchDirection,
  onPatch,
  onSelectPrimary,
  onFuse,
  onGoMindmap,
  onRunExecution
}) => {
  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F8F8F6] dark:bg-[#141518]">
      {/* Sticky Detail Header Bar */}
      <div className="shrink-0 px-6 py-2.5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#17181C] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回横向对比
          </button>

          <span className="h-4 w-px bg-black/[0.08] dark:bg-white/[0.1]" />

          {/* Quick Direction Switcher */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.07] text-[11.5px]">
            {allDirections.map((d, idx) => {
              const active = d.id === direction.id
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSwitchDirection(d.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md transition-all whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-[#262830] text-zinc-900 dark:text-zinc-100 font-semibold shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {d.isPrimary && (
                    <Star className="w-2.5 h-2.5 fill-current text-[#225d4e] dark:text-emerald-400" />
                  )}
                  <span>{shortDirectionLabel(d.label, idx)}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleEditing}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium border transition-colors whitespace-nowrap ${
              editing
                ? 'bg-[#225d4e] border-[#225d4e] text-white'
                : 'border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#202228] text-zinc-700 dark:text-zinc-200 hover:border-[#225d4e]'
            }`}
          >
            <Pencil className="w-3 h-3" />
            {editing ? '完成编辑' : '编辑文案'}
          </button>

          {!direction.isPrimary && (
            <>
              <button
                type="button"
                onClick={onSelectPrimary}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#225d4e]/10 hover:bg-[#225d4e]/18 text-[#225d4e] dark:text-emerald-300 text-[12px] font-medium transition-colors whitespace-nowrap"
              >
                <Star className="w-3 h-3" />
                设为主推
              </button>
              <button
                type="button"
                onClick={onFuse}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#202228] hover:border-[#225d4e] text-[12px] text-zinc-700 dark:text-zinc-200 transition-colors whitespace-nowrap"
              >
                <GitMerge className="w-3 h-3" />
                融合分支
              </button>
            </>
          )}

          <button
            type="button"
            disabled={isAgentRunning}
            onClick={onRunExecution}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#202228] hover:bg-zinc-50 disabled:opacity-45 text-[12px] text-zinc-700 dark:text-zinc-200 transition-colors whitespace-nowrap"
          >
            <Layers className="w-3 h-3" />
            拆报价
          </button>

          {direction.isPrimary && (
            <button
              type="button"
              onClick={onGoMindmap}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium shadow-xs transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              在导图中深化
            </button>
          )}
        </div>
      </div>

      {/* Full-Page Editorial Reading Canvas */}
      <div className="flex-1 overflow-y-auto px-6 py-6 selectable">
        <div className="max-w-[1060px] mx-auto space-y-5">
          {/* Hero Summary Card */}
          <div
            className={`rounded-2xl border p-6 bg-white dark:bg-[#1A1C21] shadow-[0_1px_4px_rgba(0,0,0,0.025)] ${
              direction.isPrimary
                ? 'border-[#225d4e]/35 border-l-4 border-l-[#225d4e]'
                : 'border-black/[0.08] dark:border-white/[0.09]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex-1 min-w-[260px] space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      direction.isPrimary
                        ? 'bg-[#225d4e] text-white'
                        : 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    {direction.isPrimary && <Star className="w-3 h-3 fill-current" />}
                    {direction.label}
                  </span>
                  {editing ? (
                    <input
                      value={direction.positioningTag}
                      onChange={(e) => onPatch({ positioningTag: e.target.value })}
                      className="px-2 py-0.5 rounded border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] text-[12px] outline-none focus:border-[#225d4e]"
                    />
                  ) : (
                    <span className="text-[12px] text-zinc-500 dark:text-zinc-400">
                      {direction.positioningTag}
                    </span>
                  )}
                </div>

                {editing ? (
                  <div className="space-y-2 pt-1">
                    <input
                      value={direction.title}
                      onChange={(e) => onPatch({ title: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] text-[18px] font-semibold outline-none focus:border-[#225d4e]"
                    />
                    <input
                      value={direction.slogan}
                      onChange={(e) => onPatch({ slogan: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] text-[13.5px] text-[#225d4e] dark:text-emerald-300 outline-none focus:border-[#225d4e]"
                    />
                  </div>
                ) : (
                  <>
                    <h2 className="text-[20px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                      {direction.title}
                    </h2>
                    {direction.slogan && (
                      <div className="text-[14px] font-medium text-[#225d4e] dark:text-emerald-400">
                        “{direction.slogan}”
                      </div>
                    )}
                  </>
                )}

                {direction.toneKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1.5">
                    {direction.toneKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-2.5 py-0.5 rounded-md text-[11.5px] bg-[#225d4e]/[0.07] dark:bg-emerald-500/12 text-[#225d4e] dark:text-emerald-300 font-medium"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Budget Score Widget */}
              <div className="w-[152px] shrink-0 rounded-xl bg-zinc-50 dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.08] p-3.5 text-center">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                  预算契合度
                </div>
                <div className="text-[26px] font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 leading-tight mt-0.5">
                  {direction.budgetFitScore}
                  <span className="text-[12px] font-normal text-zinc-400">/100</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden mt-2">
                  <div
                    className={`h-full rounded-full ${getScoreBarClass(direction.budgetFitScore)}`}
                    style={{ width: `${direction.budgetFitScore}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Core Strategy: Big Idea + Audience Insight */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[#225d4e]/20 bg-[#225d4e]/[0.03] dark:bg-emerald-500/[0.06] p-5 space-y-2">
              <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#225d4e] dark:text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Big Idea 核心创意
              </div>
              {editing ? (
                <textarea
                  rows={5}
                  value={direction.bigIdea}
                  onChange={(e) => onPatch({ bigIdea: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141518] text-[13.5px] leading-relaxed outline-none focus:border-[#225d4e]"
                />
              ) : (
                <p className="text-[13.5px] text-zinc-800 dark:text-zinc-100 leading-[1.8]">
                  {direction.bigIdea}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-5 space-y-2">
              <div className="text-[11.5px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                受众洞察
              </div>
              {editing ? (
                <textarea
                  rows={5}
                  value={direction.insight}
                  onChange={(e) => onPatch({ insight: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] text-[13.5px] leading-relaxed outline-none focus:border-[#225d4e]"
                />
              ) : (
                <p className="text-[13.5px] text-zinc-600 dark:text-zinc-300 leading-[1.8]">
                  {direction.insight}
                </p>
              )}
            </div>
          </div>

          {/* Visual & Material Direction */}
          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-5 space-y-2">
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5" />
              视觉与材质定调
            </div>
            {editing ? (
              <textarea
                rows={3}
                value={direction.visualDirection}
                onChange={(e) => onPatch({ visualDirection: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#141518] text-[13.5px] leading-relaxed outline-none focus:border-[#225d4e]"
              />
            ) : (
              <p className="text-[13.5px] text-zinc-700 dark:text-zinc-200 leading-[1.8]">
                {direction.visualDirection}
              </p>
            )}
          </div>

          {/* Spatial Zones Planning (Proportion Bar + 2-col Grid) */}
          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <LayoutGrid className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                空间分区规划
                <span className="text-[11.5px] font-normal text-zinc-400 tabular-nums">
                  （共 {direction.spatialZones.length} 个分区）
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <ZoneProportionBar zones={direction.spatialZones} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                {direction.spatialZones.map((z, idx) => (
                  <span key={z.id} className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        ZONE_BAR_COLORS[idx % ZONE_BAR_COLORS.length]
                      }`}
                    />
                    <span>{z.name}</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-75">
                      {z.areaRatio}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {direction.spatialZones.map((z, idx) => (
                <div
                  key={z.id}
                  className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-white/[0.025] p-4 space-y-2"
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

                  {z.keyVisualElement && (
                    <div className="text-[12px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                      <span className="text-zinc-400 mr-1">视觉锚点：</span>
                      {z.keyVisualElement}
                    </div>
                  )}

                  {z.craftHint && (
                    <div className="text-[11.5px] text-[#225d4e] dark:text-emerald-300 bg-[#225d4e]/[0.06] dark:bg-emerald-500/10 rounded-lg px-2.5 py-1.5 leading-relaxed">
                      建议工艺：{z.craftHint}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 2-Column Interaction Mechanics + Viral Hooks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-5 space-y-3">
              <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Workflow className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                体验动线与互动机制
              </div>
              <ol className="space-y-2.5">
                {direction.interactionMechanics.map((m, i) => {
                  const { tag, body } = splitTagPrefix(m)
                  return (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 text-[12.5px] text-zinc-700 dark:text-zinc-200 leading-relaxed"
                    >
                      <span className="w-5 h-5 rounded-full bg-zinc-100 dark:bg-white/[0.08] text-zinc-500 dark:text-zinc-300 text-[10.5px] font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <div className="flex-1">
                        {tag && (
                          <span className="inline-block mr-1.5 px-1.5 py-px rounded bg-[#225d4e]/10 text-[#225d4e] dark:bg-emerald-500/15 dark:text-emerald-300 text-[11px] font-medium">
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

            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1A1C21] p-5 space-y-3">
              <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-[#225d4e] dark:text-emerald-400" />
                社交传播钩子 (UGC)
              </div>
              <ul className="space-y-2.5">
                {direction.viralHooks.map((h, i) => (
                  <li
                    key={i}
                    className="rounded-xl bg-[#225d4e]/[0.045] dark:bg-emerald-500/[0.08] border border-[#225d4e]/15 px-3.5 py-2.5 text-[12.5px] text-zinc-800 dark:text-zinc-100 leading-relaxed"
                  >
                    {h}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Feasibility & Budget Evaluation */}
          <div className="rounded-2xl bg-amber-50/65 dark:bg-amber-950/20 border border-amber-500/25 p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-amber-900 dark:text-amber-300">
                <ShieldAlert className="w-4 h-4" />
                AE 落地排雷与预算评估
              </div>
              <span className="text-[11.5px] font-mono tabular-nums text-amber-800/80 dark:text-amber-300/80">
                预算契合 {direction.budgetFitScore}/100
              </span>
            </div>
            {editing ? (
              <textarea
                rows={2}
                value={direction.budgetFitComment}
                onChange={(e) => onPatch({ budgetFitComment: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-amber-500/30 bg-white dark:bg-[#141518] text-[12.5px] leading-relaxed outline-none"
              />
            ) : (
              <p className="text-[13px] text-amber-950/90 dark:text-amber-100/90 leading-relaxed font-medium">
                {direction.budgetFitComment}
              </p>
            )}
            {direction.feasibilityNotes.length > 0 && (
              <ul className="space-y-1.5 pt-1 text-[12.5px] text-amber-900/85 dark:text-amber-200/85 list-disc pl-4.5 leading-relaxed">
                {direction.feasibilityNotes.map((n, idx) => (
                  <li key={idx}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
