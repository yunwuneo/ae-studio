import React, { useEffect, useState } from 'react'
import {
  Bot,
  Check,
  Columns3,
  Eye,
  GitMerge,
  Network,
  Pencil,
  ShieldAlert,
  Sparkles,
  Star
} from 'lucide-react'
import type { MindmapNodeItem, Project, StrategyDirection } from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

interface DirectionsPanelProps {
  project: Project
}

type ViewMode = 'focus' | 'compare'
type DetailTab = 'concept' | 'mechanics' | 'feasibility'

function splitTagPrefix(text: string): { tag?: string; body: string } {
  const m = text.match(/^【([^】]{1,12})】\s*(.+)$/)
  if (!m) return { body: text }
  return { tag: m[1], body: m[2] }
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
  const { updateProject, setStrategySubView, openCopilotWithPrompt, notify } = useWorkspaceStore()

  const strategies = project.strategies
  const primaryDir = strategies.find((s) => s.isPrimary) || strategies[0] || null

  const [viewMode, setViewMode] = useState<ViewMode>('focus')
  const [focusedId, setFocusedId] = useState<string | null>(primaryDir?.id ?? null)
  const [detailTab, setDetailTab] = useState<DetailTab>('concept')
  const [editDrawerOpen, setEditDrawerOpen] = useState(false)

  useEffect(() => {
    const nextPrimary = project.strategies.find((s) => s.isPrimary) || project.strategies[0] || null
    setFocusedId(nextPrimary?.id ?? null)
    setDetailTab('concept')
    setEditDrawerOpen(false)
    setViewMode('focus')
  }, [project.id])

  const focused = strategies.find((s) => s.id === focusedId) || primaryDir || strategies[0] || null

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
    notify(`已将「${dir.title}」设为主推方案`, 'success')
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
      }))
    ]
    await updateProject({
      ...project,
      mindmap: { nodes: [...project.mindmap.nodes, ...additions] }
    })
    notify(`已融合「${dir.label}」亮点至思维导图`, 'success')
    setStrategySubView('mindmap')
  }

  if (strategies.length === 0 || !focused) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2 text-zinc-400">
        <Sparkles className="w-6 h-6 opacity-40" />
        <p className="text-[13px]">尚未生成策略方向，点击右上角「生成策略方向」开始</p>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto px-6 py-6 bg-[#F7F7F5] dark:bg-[#111214] selectable">
      <div className="max-w-[980px] mx-auto space-y-6">
        {/* Hairline Direction Selector Bar + Compare Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.07] dark:border-white/[0.08] pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {strategies.map((dir) => {
              const isSelected = viewMode === 'focus' && dir.id === focused.id
              return (
                <button
                  key={dir.id}
                  type="button"
                  onClick={() => {
                    setViewMode('focus')
                    setFocusedId(dir.id)
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[12.5px] transition-colors ${
                    isSelected
                      ? 'border-[#225d4e] bg-white dark:bg-[#17181B] text-zinc-900 dark:text-zinc-50 font-medium'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {dir.isPrimary && (
                    <Star className="w-3 h-3 fill-[#225d4e] text-[#225d4e] dark:fill-emerald-400 dark:text-emerald-400 shrink-0" />
                  )}
                  <span className="truncate max-w-[180px]">{dir.title}</span>
                  <span className="text-[11px] font-mono tabular-nums opacity-60">
                    {dir.budgetFitScore}分
                  </span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'focus' ? 'compare' : 'focus'))}
            className="h-7 px-2.5 rounded-md text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            {viewMode === 'focus' ? (
              <>
                <Columns3 className="w-3.5 h-3.5" />
                <span>并排对比</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>单方案详情</span>
              </>
            )}
          </button>
        </div>

        {viewMode === 'focus' ? (
          <div className="space-y-6">
            {/* Editorial Direction Header (No Box, No Duplicate Solid CTA) */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 text-[12px] text-zinc-400">
                  <span className="font-medium text-[#225d4e] dark:text-emerald-300">
                    {focused.isPrimary ? '当前主推' : focused.label}
                  </span>
                  <span>·</span>
                  <span>{focused.positioningTag}</span>
                </div>
                <h2 className="text-[20px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {focused.title}
                </h2>
                {focused.slogan && (
                  <p className="text-[13.5px] text-zinc-600 dark:text-zinc-300">
                    “{focused.slogan}”
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {focused.isPrimary ? (
                  <button
                    type="button"
                    onClick={() => setStrategySubView('mindmap')}
                    className="h-7 px-2.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/60 text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Network className="w-3.5 h-3.5" />
                    打开导图
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSelectPrimary(focused)}
                    className="h-7 px-2.5 rounded-md border border-[#225d4e]/50 bg-[#225d4e]/[0.07] text-[#225d4e] dark:text-emerald-300 hover:bg-[#225d4e]/[0.14] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    设为主推
                  </button>
                )}

                <OverflowMenu
                  label="方案操作"
                  items={[
                    {
                      id: 'edit',
                      label: '编辑方案文案',
                      icon: <Pencil className="w-3.5 h-3.5" />,
                      onSelect: () => setEditDrawerOpen(true)
                    },
                    {
                      id: 'ai-refine',
                      label: '在 AI 协作者中微调',
                      icon: <Bot className="w-3.5 h-3.5" />,
                      onSelect: () => openCopilotWithPrompt(`针对「${focused.title}」，请帮我优化：`)
                    },
                    ...(!focused.isPrimary
                      ? [
                          {
                            id: 'fuse',
                            label: '融合互动亮点进导图',
                            icon: <GitMerge className="w-3.5 h-3.5" />,
                            onSelect: () => void handleFuseToMindmap(focused)
                          }
                        ]
                      : [])
                  ]}
                />
              </div>
            </div>

            {/* Inner Secondary Tabs */}
            <div className="flex items-center gap-5 border-b border-black/[0.07] dark:border-white/[0.08] text-[12.5px]">
              {(
                [
                  { key: 'concept', label: '创意与空间', count: focused.spatialZones.length },
                  {
                    key: 'mechanics',
                    label: '互动与传播',
                    count: focused.interactionMechanics.length + focused.viralHooks.length
                  },
                  { key: 'feasibility', label: '预算与排雷', count: focused.budgetFitScore }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setDetailTab(tab.key)}
                  className={`pb-2.5 -mb-px border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                    detailTab === tab.key
                      ? 'border-[#225d4e] dark:border-emerald-400 text-zinc-900 dark:text-zinc-100 font-medium'
                      : 'border-transparent text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[11px] tabular-nums opacity-65">
                    {tab.key === 'feasibility' ? `${tab.count}分` : tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Tab Content (Clean Flat Editorial Hierarchy) */}
            {detailTab === 'concept' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-6 border-b border-black/[0.07] dark:border-white/[0.08]">
                  <div className="space-y-1.5">
                    <div className="text-[11.5px] font-medium text-[#225d4e] dark:text-emerald-300">
                      核心创意 · Big Idea
                    </div>
                    <p className="text-[13.5px] text-zinc-800 dark:text-zinc-100 leading-[1.8]">
                      {focused.bigIdea}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11.5px] font-medium text-zinc-400">受众洞察</div>
                    <p className="text-[13.5px] text-zinc-600 dark:text-zinc-300 leading-[1.8]">
                      {focused.insight}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 pb-6 border-b border-black/[0.07] dark:border-white/[0.08]">
                  <div className="text-[11.5px] font-medium text-zinc-400">视觉与材质定调</div>
                  <p className="text-[13.5px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    {focused.visualDirection}
                  </p>
                </div>

                {/* Hairline Spatial Zones List */}
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-zinc-500">空间分区</div>
                  <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                    {focused.spatialZones.map((z, idx) => (
                      <div
                        key={z.id}
                        className="py-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 text-[13px]"
                      >
                        <div className="md:col-span-4 flex items-baseline gap-2.5">
                          <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                            0{idx + 1}
                          </span>
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {z.name}
                          </span>
                          <span className="text-[11.5px] font-mono tabular-nums text-[#225d4e] dark:text-emerald-300">
                            {z.areaRatio}
                          </span>
                        </div>
                        <div className="md:col-span-8 space-y-1">
                          <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
                            {z.purpose}
                          </p>
                          {z.craftHint && (
                            <p className="text-[12px] text-zinc-400">工艺：{z.craftHint}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'mechanics' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-3">
                  <div className="text-[12px] font-medium text-zinc-500 pb-1.5 border-b border-black/[0.07] dark:border-white/[0.08]">
                    体验动线与互动机制
                  </div>
                  <ol className="space-y-3 text-[13px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    {focused.interactionMechanics.map((m, i) => {
                      const { tag, body } = splitTagPrefix(m)
                      return (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="font-mono text-[11.5px] tabular-nums text-zinc-400 mt-0.5 shrink-0">
                            0{i + 1}
                          </span>
                          <div>
                            {tag && (
                              <span className="font-medium text-zinc-900 dark:text-zinc-50 mr-1">
                                [{tag}]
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
                  <div className="text-[12px] font-medium text-zinc-500 pb-1.5 border-b border-black/[0.07] dark:border-white/[0.08]">
                    社交传播钩子 (UGC)
                  </div>
                  <ul className="space-y-3 text-[13px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    {focused.viralHooks.map((h, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#225d4e] dark:bg-emerald-400 mt-2 shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {detailTab === 'feasibility' && (
              <div className="space-y-6">
                <div className="flex items-baseline gap-6 pb-5 border-b border-black/[0.07] dark:border-white/[0.08]">
                  <div>
                    <div className="text-[11px] text-zinc-400">预算匹配度</div>
                    <div className="text-[24px] font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                      {focused.budgetFitScore}
                      <span className="text-[13px] font-normal text-zinc-400">/100</span>
                    </div>
                  </div>
                  <p className="text-[13.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed flex-1">
                    {focused.budgetFitComment}
                  </p>
                </div>

                {focused.feasibilityNotes.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-amber-700 dark:text-amber-300">
                      <ShieldAlert className="w-4 h-4" />
                      落地排雷提示
                    </div>
                    <ul className="space-y-2 text-[13px] text-zinc-600 dark:text-zinc-300 leading-relaxed pl-5 list-disc">
                      {focused.feasibilityNotes.map((n, idx) => (
                        <li key={idx}>{n}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Clean Hairline Comparison Table */
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-black/[0.07] dark:divide-white/[0.08] border-t border-black/[0.07] dark:border-white/[0.08]">
            {strategies.map((dir) => (
              <div key={dir.id} className="py-5 md:px-5 first:md:pl-0 last:md:pr-0 space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-medium text-[#225d4e] dark:text-emerald-300">
                    {dir.isPrimary ? '主推' : dir.label}
                  </span>
                  <span className="font-mono tabular-nums text-zinc-400">
                    {dir.budgetFitScore}分
                  </span>
                </div>
                <h3
                  onClick={() => {
                    setFocusedId(dir.id)
                    setViewMode('focus')
                  }}
                  className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100 hover:text-[#225d4e] dark:hover:text-emerald-300 cursor-pointer"
                >
                  {dir.title}
                </h3>
                <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed line-clamp-4">
                  {dir.bigIdea}
                </p>
                <div className="pt-2 flex items-center gap-3 text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedId(dir.id)
                      setViewMode('focus')
                    }}
                    className="text-[#225d4e] dark:text-emerald-300 hover:underline"
                  >
                    查看详情
                  </button>
                  {!dir.isPrimary && (
                    <button
                      type="button"
                      onClick={() => void handleSelectPrimary(dir)}
                      className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      设为主推
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right Slide-Over Copy Editor Drawer */}
      <SlideOverDrawer
        open={editDrawerOpen}
        title="编辑策略文案"
        subtitle={focused.label}
        widthClass="w-[480px]"
        onClose={() => setEditDrawerOpen(false)}
      >
        <div className="space-y-4 text-[12.5px]">
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500">方案标题</span>
            <input
              value={focused.title}
              onChange={(e) => patchDirection(focused.id, { title: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500">定位标签</span>
            <input
              value={focused.positioningTag}
              onChange={(e) => patchDirection(focused.id, { positioningTag: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500">活动 Slogan</span>
            <input
              value={focused.slogan}
              onChange={(e) => patchDirection(focused.id, { slogan: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500">核心创意 (Big Idea)</span>
            <textarea
              rows={4}
              value={focused.bigIdea}
              onChange={(e) => patchDirection(focused.id, { bigIdea: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] leading-relaxed"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500">受众洞察</span>
            <textarea
              rows={3}
              value={focused.insight}
              onChange={(e) => patchDirection(focused.id, { insight: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] leading-relaxed"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500">视觉与材质定调</span>
            <textarea
              rows={3}
              value={focused.visualDirection}
              onChange={(e) => patchDirection(focused.id, { visualDirection: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] leading-relaxed"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500">预算控制评估</span>
            <textarea
              rows={2}
              value={focused.budgetFitComment}
              onChange={(e) => patchDirection(focused.id, { budgetFitComment: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
          </label>
        </div>
      </SlideOverDrawer>
    </div>
  )
}
