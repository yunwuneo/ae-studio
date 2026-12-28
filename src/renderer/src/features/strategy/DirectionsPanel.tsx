import React, { useCallback, useEffect, useRef, useState } from 'react'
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
import { UnderlineTabs } from '../../components/ui/UnderlineTabs'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

function parseZoneRatioWeight(ratioText: string): number {
  const m = ratioText.match(/(\d+(?:\.\d+)?)/)
  if (!m) return 1
  const val = Number(m[1])
  return Number.isFinite(val) && val > 0 ? val : 1
}

interface DirectionsPanelProps {
  project: Project
}

type ViewMode = 'focus' | 'compare'
type DetailTab = 'concept' | 'mechanics' | 'feasibility'

type EditableDirectionFields = Pick<
  StrategyDirection,
  | 'title'
  | 'positioningTag'
  | 'slogan'
  | 'bigIdea'
  | 'insight'
  | 'visualDirection'
  | 'budgetFitComment'
>

function extractEditableFields(dir: StrategyDirection): EditableDirectionFields {
  return {
    title: dir.title,
    positioningTag: dir.positioningTag,
    slogan: dir.slogan,
    bigIdea: dir.bigIdea,
    insight: dir.insight,
    visualDirection: dir.visualDirection,
    budgetFitComment: dir.budgetFitComment
  }
}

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

const MiniScoreTick: React.FC<{ score: number }> = ({ score }) => {
  const clamped = Math.min(100, Math.max(0, score))
  const tone =
    clamped >= 75
      ? 'bg-[#225d4e] dark:bg-emerald-400'
      : clamped >= 55
        ? 'bg-amber-500 dark:bg-amber-400'
        : 'bg-rose-500 dark:bg-rose-400'

  return (
    <span
      title={`预算匹配 ${clamped}/100`}
      aria-label={`预算匹配 ${clamped} 分`}
      className="inline-flex items-center gap-1.5 shrink-0"
    >
      <span className="h-[3px] w-7 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${clamped}%` }} />
      </span>
      <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
        {clamped}
      </span>
    </span>
  )
}

export const DirectionsPanel: React.FC<DirectionsPanelProps> = ({ project }) => {
  const { updateProject, setStrategySubView, openCopilotWithPrompt, notify } = useWorkspaceStore()

  const strategies = project.strategies
  const primaryDir = strategies.find((s) => s.isPrimary) || strategies[0] || null

  const [viewMode, setViewMode] = useState<ViewMode>('focus')
  const [focusedId, setFocusedId] = useState<string | null>(primaryDir?.id ?? null)
  const [enterDir, setEnterDir] = useState<number>(0)
  const [detailTab, setDetailTab] = useState<DetailTab>('concept')
  const [editDrawerOpen, setEditDrawerOpen] = useState(false)
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null)
  const [draft, setDraft] = useState<EditableDirectionFields | null>(null)

  const prevIndexRef = useRef<number>(
    Math.max(
      0,
      strategies.findIndex((s) => s.id === (primaryDir?.id ?? null))
    )
  )
  const projectRef = useRef<Project>(project)
  projectRef.current = project

  const pendingPatchRef = useRef<{ dirId: string; patch: Partial<EditableDirectionFields> } | null>(
    null
  )
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const mergePendingDraft = useCallback(
    (persist: boolean): Project => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current)
        flushTimerRef.current = null
      }
      const baseProject =
        useWorkspaceStore.getState().projects.find((p) => p.id === projectRef.current.id) ||
        projectRef.current
      const pending = pendingPatchRef.current
      if (!pending) return baseProject
      pendingPatchRef.current = null
      const merged: Project = {
        ...baseProject,
        strategies: baseProject.strategies.map((s) =>
          s.id === pending.dirId ? { ...s, ...pending.patch } : s
        )
      }
      if (persist) {
        void updateProject(merged)
      }
      return merged
    },
    [updateProject]
  )

  const flushPendingDraft = useCallback((): Project => mergePendingDraft(true), [mergePendingDraft])

  useEffect(() => {
    return () => {
      flushPendingDraft()
    }
  }, [flushPendingDraft])

  useEffect(() => {
    flushPendingDraft()
    const nextPrimary = project.strategies.find((s) => s.isPrimary) || project.strategies[0] || null
    setFocusedId(nextPrimary?.id ?? null)
    prevIndexRef.current = Math.max(
      0,
      project.strategies.findIndex((s) => s.id === (nextPrimary?.id ?? null))
    )
    setEnterDir(0)
    setDetailTab('concept')
    setEditDrawerOpen(false)
    setDraft(null)
    setViewMode('focus')
    setHoveredZoneId(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id])

  const focused = strategies.find((s) => s.id === focusedId) || primaryDir || strategies[0] || null

  // Sync draft when opening drawer or switching focused direction
  useEffect(() => {
    if (!editDrawerOpen || !focused) return
    setDraft(extractEditableFields(focused))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editDrawerOpen, focused?.id])

  const selectDirection = (dirId: string): void => {
    const nextIdx = strategies.findIndex((s) => s.id === dirId)
    const prevIdx = prevIndexRef.current
    if (nextIdx >= 0 && nextIdx !== prevIdx) {
      setEnterDir(nextIdx > prevIdx ? 10 : -10)
      prevIndexRef.current = nextIdx
    } else {
      setEnterDir(0)
    }
    if (editDrawerOpen) flushPendingDraft()
    setViewMode('focus')
    setFocusedId(dirId)
    setHoveredZoneId(null)
  }

  const updateDraftField = <K extends keyof EditableDirectionFields>(
    key: K,
    value: EditableDirectionFields[K]
  ): void => {
    if (!focused) return
    setDraft((prev) => ({
      ...(prev ?? extractEditableFields(focused)),
      [key]: value
    }))

    const cur = pendingPatchRef.current
    pendingPatchRef.current = {
      dirId: focused.id,
      patch: cur && cur.dirId === focused.id ? { ...cur.patch, [key]: value } : { [key]: value }
    }

    if (flushTimerRef.current) clearTimeout(flushTimerRef.current)
    flushTimerRef.current = setTimeout(() => {
      flushPendingDraft()
    }, 300)
  }

  const handleCloseDrawer = (): void => {
    flushPendingDraft()
    setEditDrawerOpen(false)
  }

  const handleSelectPrimary = async (dir: StrategyDirection): Promise<void> => {
    const latest = mergePendingDraft(false)
    const nextDir = latest.strategies.find((s) => s.id === dir.id) || dir
    const nextStrategies = latest.strategies.map((s) => ({
      ...s,
      isPrimary: s.id === nextDir.id
    }))
    await updateProject({
      ...latest,
      strategies: nextStrategies,
      mindmap: { nodes: buildMindmapNodesForDirection(nextDir) }
    })
    notify(`已将「${nextDir.title}」设为主推方案`, 'success')
  }

  const handleFuseToMindmap = async (dir: StrategyDirection): Promise<void> => {
    const latest = mergePendingDraft(false)
    const nextDir = latest.strategies.find((s) => s.id === dir.id) || dir
    const root = latest.mindmap.nodes.find((n) => n.parentId === null)
    if (!root) {
      await handleSelectPrimary(nextDir)
      setStrategySubView('mindmap')
      return
    }
    const fusionGroupId = `node-fuse-${nextDir.id}-${Date.now()}`
    const additions: MindmapNodeItem[] = [
      {
        id: fusionGroupId,
        parentId: root.id,
        category: 'mechanic',
        title: `融合自：${nextDir.label}`,
        detail: `${nextDir.title} · ${nextDir.slogan}`,
        sourceDirectionId: nextDir.id,
        costTag: '跨方案融合',
        adopted: true
      },
      ...nextDir.interactionMechanics.slice(0, 2).map((m, idx) => ({
        id: `${fusionGroupId}-m-${idx}`,
        parentId: fusionGroupId,
        category: 'mechanic' as const,
        title: `融合互动 0${idx + 1}`,
        detail: m,
        sourceDirectionId: nextDir.id,
        adopted: true
      }))
    ]
    await updateProject({
      ...latest,
      mindmap: { nodes: [...latest.mindmap.nodes, ...additions] }
    })
    notify(`已融合「${nextDir.label}」亮点至思维导图`, 'success')
    setStrategySubView('mindmap')
  }

  if (strategies.length === 0 || !focused) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2 text-zinc-500 dark:text-zinc-400">
        <Sparkles className="w-6 h-6 opacity-45" />
        <p className="text-[13px]">尚未生成策略方向</p>
      </div>
    )
  }

  const drawerValues = draft ?? extractEditableFields(focused)

  return (
    <div className="h-full overflow-y-auto px-6 py-6 bg-[#F7F7F5] dark:bg-[#111214] selectable">
      <div className="max-w-[980px] mx-auto space-y-6">
        {/* Hairline Direction Selector (UnderlineTabs + Mini 3px Score Tick) & Compare Toggle */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/[0.07] dark:border-white/[0.08]">
          <UnderlineTabs
            ariaLabel="策略方向切换"
            value={viewMode === 'focus' ? focused.id : ''}
            onChange={(dirId) => {
              if (dirId) selectDirection(dirId)
            }}
            className={`border-b-0 flex-1 min-w-0 overflow-x-auto ${
              viewMode === 'compare' ? '[&>span[aria-hidden="true"]]:opacity-0' : ''
            }`}
            options={strategies.map((dir) => ({
              value: dir.id,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {dir.isPrimary && (
                    <Star className="w-3 h-3 fill-[#225d4e] text-[#225d4e] dark:fill-emerald-400 dark:text-emerald-400 shrink-0" />
                  )}
                  <span className="truncate max-w-[180px]">{dir.title}</span>
                </span>
              ),
              badge: <MiniScoreTick score={dir.budgetFitScore} />
            }))}
          />

          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'focus' ? 'compare' : 'focus'))}
            className="ae-press mb-2 h-7 px-2.5 rounded-md text-[12px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5 shrink-0"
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
          <div
            key={focused.id}
            style={
              {
                '--ae-enter-x': `${enterDir}px`,
                '--ae-enter-y': '0px'
              } as React.CSSProperties
            }
            className="ae-enter space-y-6"
          >
            {/* Editorial Direction Header (No Box, No Duplicate Solid CTA) */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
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
                    className="ae-press ae-btn-secondary h-7 px-2.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#17181B] hover:border-[#225d4e]/60 text-[12px] text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
                  >
                    <Network className="w-3.5 h-3.5" />
                    打开导图
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSelectPrimary(focused)}
                    className="ae-press h-7 px-2.5 rounded-md border border-[#225d4e]/50 bg-[#225d4e]/[0.07] text-[#225d4e] dark:text-emerald-300 hover:bg-[#225d4e]/[0.14] text-[12px] font-medium inline-flex items-center gap-1.5"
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

            {/* Inner Secondary Tabs with Gliding Ink Underline */}
            <UnderlineTabs
              ariaLabel="策略详情分类"
              value={detailTab}
              onChange={setDetailTab}
              options={[
                { value: 'concept', label: '创意与空间', badge: focused.spatialZones.length },
                {
                  value: 'mechanics',
                  label: '互动与传播',
                  badge: focused.interactionMechanics.length + focused.viralHooks.length
                },
                {
                  value: 'feasibility',
                  label: '预算与排雷',
                  badge: `${focused.budgetFitScore}分`
                }
              ]}
            />

            {/* Tab Content (Clean Flat Editorial Hierarchy) */}
            <div key={detailTab} className="ae-enter">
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
                      <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                        受众洞察
                      </div>
                      <p className="text-[13.5px] text-zinc-600 dark:text-zinc-300 leading-[1.8]">
                        {focused.insight}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 pb-6 border-b border-black/[0.07] dark:border-white/[0.08]">
                    <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                      视觉与材质定调
                    </div>
                    <p className="text-[13.5px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                      {focused.visualDirection}
                    </p>
                  </div>

                  {/* Spatial Zones with Keyboard-Accessible Proportional Space Allocation Bar */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                        空间分区 ·{' '}
                        {project.venueAreaSqm > 0 ? `${project.venueAreaSqm}㎡ 面积配比` : '比例分配'}
                      </div>
                      <div className="text-[11.5px] tabular-nums text-zinc-500 dark:text-zinc-400 h-4">
                        {hoveredZoneId
                          ? (() => {
                              const hz = focused.spatialZones.find((z) => z.id === hoveredZoneId)
                              return hz ? (
                                <span className="text-[#225d4e] dark:text-emerald-300 font-medium">
                                  {hz.name} · {hz.areaRatio}
                                </span>
                              ) : null
                            })()
                          : `共 ${focused.spatialZones.length} 个功能区`}
                      </div>
                    </div>

                    {focused.spatialZones.length > 0 &&
                      (() => {
                        const weights = focused.spatialZones.map((z) =>
                          parseZoneRatioWeight(z.areaRatio)
                        )
                        const totalWeight = weights.reduce((s, w) => s + w, 0) || 1
                        return (
                          <div className="flex items-center gap-[3px] h-2 w-full">
                            {focused.spatialZones.map((z, idx) => {
                              const pct = (weights[idx] / totalWeight) * 100
                              const isHovered = hoveredZoneId === z.id
                              const isDimmed = Boolean(hoveredZoneId && !isHovered)
                              return (
                                <button
                                  key={z.id}
                                  type="button"
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`${z.name}，占比 ${z.areaRatio}`}
                                  onMouseEnter={() => setHoveredZoneId(z.id)}
                                  onMouseLeave={() => setHoveredZoneId(null)}
                                  onFocus={() => setHoveredZoneId(z.id)}
                                  onBlur={() => setHoveredZoneId(null)}
                                  style={{ width: `${pct}%` }}
                                  title={`${z.name} (${z.areaRatio})`}
                                  className={`h-full rounded-[3px] cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[#225d4e] dark:focus-visible:ring-emerald-400 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                    isHovered
                                      ? 'bg-[#225d4e] dark:bg-emerald-400 scale-y-[1.45]'
                                      : idx === 0
                                        ? 'bg-[#225d4e]/75 dark:bg-emerald-400/75'
                                        : idx === 1
                                          ? 'bg-[#225d4e]/45 dark:bg-emerald-400/45'
                                          : idx === 2
                                            ? 'bg-zinc-400/55 dark:bg-zinc-500/65'
                                            : 'bg-zinc-300/75 dark:bg-zinc-700'
                                  } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
                                />
                              )
                            })}
                          </div>
                        )
                      })()}

                    <div className="border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                      {focused.spatialZones.map((z, idx) => {
                        const isHovered = hoveredZoneId === z.id
                        return (
                          <div
                            key={z.id}
                            onMouseEnter={() => setHoveredZoneId(z.id)}
                            onMouseLeave={() => setHoveredZoneId(null)}
                            className={`ae-row py-3.5 pl-2.5 pr-1.5 grid grid-cols-1 md:grid-cols-12 gap-3 text-[13px] ${
                              isHovered ? 'bg-black/[0.025] dark:bg-white/[0.035]' : ''
                            }`}
                          >
                            <div className="md:col-span-4 flex items-baseline gap-2.5">
                              <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                0{idx + 1}
                              </span>
                              <span
                                className={`font-medium transition-colors ${
                                  isHovered
                                    ? 'text-[#225d4e] dark:text-emerald-300'
                                    : 'text-zinc-900 dark:text-zinc-100'
                                }`}
                              >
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
                                <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                                  工艺：{z.craftHint}
                                </p>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'mechanics' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div className="space-y-3">
                    <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400 pb-1.5 border-b border-black/[0.07] dark:border-white/[0.08]">
                      体验动线与互动机制
                    </div>
                    <ol className="space-y-3 text-[13px] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                      {focused.interactionMechanics.map((m, i) => {
                        const { tag, body } = splitTagPrefix(m)
                        return (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="font-mono text-[11.5px] tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5 shrink-0">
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
                    <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400 pb-1.5 border-b border-black/[0.07] dark:border-white/[0.08]">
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
                  <div className="flex flex-col sm:flex-row sm:items-center gap-6 pb-5 border-b border-black/[0.07] dark:border-white/[0.08]">
                    <div className="shrink-0 space-y-1.5 min-w-[132px]">
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">预算匹配度</div>
                      <div className="text-[24px] font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 leading-none">
                        {focused.budgetFitScore}
                        <span className="text-[13px] font-normal text-zinc-500 dark:text-zinc-400">
                          /100
                        </span>
                      </div>
                      <div className="h-[3px] w-32 rounded-full bg-black/[0.07] dark:bg-white/[0.09] overflow-hidden">
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(0, focused.budgetFitScore))}%`,
                            transition: 'width 420ms var(--ease-move)'
                          }}
                          className={`h-full rounded-full ${
                            focused.budgetFitScore >= 75
                              ? 'bg-[#225d4e] dark:bg-emerald-400'
                              : focused.budgetFitScore >= 55
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                          }`}
                        />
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
          </div>
        ) : (
          /* Clean Hairline Comparison Table (No Rounded Hover Background Fighting Dividers) */
          <div className="ae-enter grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-black/[0.07] dark:divide-white/[0.08] border-t border-black/[0.07] dark:border-white/[0.08]">
            {strategies.map((dir) => (
              <div
                key={dir.id}
                className="group py-5 md:px-5 first:md:pl-3 last:md:pr-3 space-y-3 hover:bg-black/[0.018] dark:hover:bg-white/[0.024] transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-medium text-[#225d4e] dark:text-emerald-300">
                    {dir.isPrimary ? '主推' : dir.label}
                  </span>
                  <MiniScoreTick score={dir.budgetFitScore} />
                </div>
                <button
                  type="button"
                  onClick={() => selectDirection(dir.id)}
                  className="block text-left text-[15px] font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 transition-colors"
                >
                  {dir.title}
                </button>
                <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed line-clamp-4">
                  {dir.bigIdea}
                </p>
                <div className="pt-2 flex items-center gap-3 text-[12px]">
                  <button
                    type="button"
                    onClick={() => selectDirection(dir.id)}
                    className="ae-press text-[#225d4e] dark:text-emerald-300 hover:underline font-medium"
                  >
                    查看详情
                  </button>
                  {!dir.isPrimary && (
                    <button
                      type="button"
                      onClick={() => void handleSelectPrimary(dir)}
                      className="ae-press text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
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

      {/* Right Slide-Over Copy Editor Drawer (Debounced Draft Persistence, Flush on Blur/Close) */}
      <SlideOverDrawer
        open={editDrawerOpen}
        title="编辑策略文案"
        subtitle={focused.label}
        widthClass="w-[480px]"
        onClose={handleCloseDrawer}
      >
        <div className="space-y-4 text-[12.5px]">
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">方案标题</span>
            <input
              value={drawerValues.title}
              onChange={(e) => updateDraftField('title', e.target.value)}
              onBlur={flushPendingDraft}
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">定位标签</span>
            <input
              value={drawerValues.positioningTag}
              onChange={(e) => updateDraftField('positioningTag', e.target.value)}
              onBlur={flushPendingDraft}
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">活动 Slogan</span>
            <input
              value={drawerValues.slogan}
              onChange={(e) => updateDraftField('slogan', e.target.value)}
              onBlur={flushPendingDraft}
              className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
              核心创意 (Big Idea)
            </span>
            <textarea
              rows={4}
              value={drawerValues.bigIdea}
              onChange={(e) => updateDraftField('bigIdea', e.target.value)}
              onBlur={flushPendingDraft}
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] leading-relaxed"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">受众洞察</span>
            <textarea
              rows={3}
              value={drawerValues.insight}
              onChange={(e) => updateDraftField('insight', e.target.value)}
              onBlur={flushPendingDraft}
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] leading-relaxed"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">视觉与材质定调</span>
            <textarea
              rows={3}
              value={drawerValues.visualDirection}
              onChange={(e) => updateDraftField('visualDirection', e.target.value)}
              onBlur={flushPendingDraft}
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] leading-relaxed"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">预算控制评估</span>
            <textarea
              rows={2}
              value={drawerValues.budgetFitComment}
              onChange={(e) => updateDraftField('budgetFitComment', e.target.value)}
              onBlur={flushPendingDraft}
              className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
            />
          </label>
        </div>
      </SlideOverDrawer>
    </div>
  )
}
