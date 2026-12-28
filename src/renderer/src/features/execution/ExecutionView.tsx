import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bot,
  ChevronRight,
  Download,
  Plus,
  RefreshCw,
  Repeat,
  Sparkles,
  Trash2
} from 'lucide-react'
import type {
  BudgetItem,
  ExecutionSubView,
  MaterialItem,
  Project,
  TimelineMilestone
} from '@shared/types'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { Switch } from '../../components/ui/Switch'
import { useReducedMotion } from '../../components/ui/motion'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'
import { BudgetRuler } from './BudgetRuler'
import { CostCompositionBar, type CostCategorySlice } from './CostCompositionBar'
import { getDaysUntilDate, TimelineRail } from './TimelineRail'

type SimulationLens = 'all' | 'no-optional' | 'must-only'

type DrawerTarget =
  | { kind: 'budget'; id: string }
  | { kind: 'material'; id: string }
  | { kind: 'milestone'; id: string }
  | null

interface ExecutionViewProps {
  project: Project
}

const PRIORITY_META: Record<
  BudgetItem['priority'],
  { glyph: string; label: string; glyphClass: string }
> = {
  must: {
    glyph: '●',
    label: '必选',
    glyphClass: 'text-[#225d4e] dark:text-emerald-400'
  },
  recommended: {
    glyph: '◐',
    label: '推荐',
    glyphClass: 'text-amber-600 dark:text-amber-400'
  },
  optional: {
    glyph: '○',
    label: '备选',
    glyphClass: 'text-zinc-500 dark:text-zinc-400'
  }
}

function isIncludedInLens(item: BudgetItem, lens: SimulationLens): boolean {
  if (lens === 'no-optional') return item.priority !== 'optional'
  if (lens === 'must-only') return item.priority === 'must'
  return true
}

function getNormalizedBudgetRange(item: BudgetItem): {
  min: number
  max: number
  mid: number
} {
  const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0
  const rawMin = Number.isFinite(item.unitPriceMin) ? item.unitPriceMin : 0
  const rawMax = Number.isFinite(item.unitPriceMax) ? item.unitPriceMax : 0
  const lo = Math.max(0, Math.min(rawMin, rawMax))
  const hi = Math.max(0, Math.max(rawMin, rawMax))
  const min = qty * lo
  const max = qty * hi
  return { min, max, mid: (min + max) / 2 }
}

function formatWanShort(yuan: number): string {
  const abs = Math.abs(yuan)
  if (abs === 0) return '¥0'
  if (abs >= 10000) {
    const wan = abs / 10000
    const s = wan >= 100 ? Math.round(wan).toString() : wan.toFixed(1).replace(/\.0$/, '')
    return `${yuan < 0 ? '-' : ''}¥${s}万`
  }
  return `${yuan < 0 ? '-' : ''}¥${Math.round(abs).toLocaleString('zh-CN')}`
}

function formatRangeCompact(minVal: number, maxVal: number): string {
  const min = Math.max(0, Math.min(minVal, maxVal))
  const max = Math.max(0, minVal, maxVal)
  if (max >= 10000) {
    const minW = (min / 10000).toFixed(1).replace(/\.0$/, '')
    const maxW = (max / 10000).toFixed(1).replace(/\.0$/, '')
    if (minW === maxW) return `¥${maxW} 万`
    return `¥${minW}–${maxW} 万`
  }
  const minI = Math.round(min)
  const maxI = Math.round(max)
  if (minI === maxI) return `¥${maxI.toLocaleString('zh-CN')}`
  return `¥${minI.toLocaleString('zh-CN')}–${maxI.toLocaleString('zh-CN')}`
}

export const ExecutionView: React.FC<ExecutionViewProps> = ({ project }) => {
  const reducedMotion = useReducedMotion()
  const {
    executionSubView,
    setExecutionSubView,
    updateProject,
    runAgentTask,
    openCopilotWithPrompt,
    isAgentRunning,
    activeRunMeta,
    exportProject,
    notify
  } = useWorkspaceStore()

  const [drawerTarget, setDrawerTarget] = useState<DrawerTarget>(null)
  const [simLens, setSimLens] = useState<SimulationLens>('all')
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null)
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({})
  const [collapsedZones, setCollapsedZones] = useState<Record<string, boolean>>({})
  const [flashedId, setFlashedId] = useState<string | null>(null)
  const flashTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setDrawerTarget(null)
    setSimLens('all')
    setHoveredCategory(null)
    setCollapsedCategories({})
    setCollapsedZones({})
    setFlashedId(null)
  }, [project.id])

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current)
      }
    }
  }, [])

  const triggerFlash = useCallback((id: string): void => {
    setFlashedId(id)
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current)
    }
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedId((cur) => (cur === id ? null : cur))
      flashTimerRef.current = null
    }, 950)
  }, [])

  const { materials, budgetItems, milestones, summaryNotes } = project.execution
  const hasData = budgetItems.length > 0 || materials.length > 0
  const isReplanning =
    isAgentRunning &&
    activeRunMeta?.capability === 'execution_plan' &&
    activeRunMeta?.projectId === project.id

  const daysUntilEvent = useMemo(
    () => getDaysUntilDate(project.targetDate),
    [project.targetDate]
  )

  // Budget aggregations (respecting pure-view simulation lens)
  const effectiveLens: SimulationLens = simLens
  const activeBudgetItems = useMemo(
    () => budgetItems.filter((item) => isIncludedInLens(item, effectiveLens)),
    [budgetItems, effectiveLens]
  )

  const allTotalMin = useMemo(
    () => budgetItems.reduce((sum, i) => sum + getNormalizedBudgetRange(i).min, 0),
    [budgetItems]
  )
  const allTotalMax = useMemo(
    () => budgetItems.reduce((sum, i) => sum + getNormalizedBudgetRange(i).max, 0),
    [budgetItems]
  )
  const simTotalMin = useMemo(
    () => activeBudgetItems.reduce((sum, i) => sum + getNormalizedBudgetRange(i).min, 0),
    [activeBudgetItems]
  )
  const simTotalMax = useMemo(
    () => activeBudgetItems.reduce((sum, i) => sum + getNormalizedBudgetRange(i).max, 0),
    [activeBudgetItems]
  )
  const simTotalMid = useMemo(
    () => activeBudgetItems.reduce((sum, i) => sum + getNormalizedBudgetRange(i).mid, 0),
    [activeBudgetItems]
  )

  const categoryGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        category: string
        items: BudgetItem[]
        simMin: number
        simMax: number
        simMid: number
        fullMid: number
        simCount: number
      }
    >()

    for (const item of budgetItems) {
      const key = item.category?.trim() || '未分类'
      let group = map.get(key)
      if (!group) {
        group = {
          category: key,
          items: [],
          simMin: 0,
          simMax: 0,
          simMid: 0,
          fullMid: 0,
          simCount: 0
        }
        map.set(key, group)
      }
      group.items.push(item)
      const { min: itemMin, max: itemMax, mid: itemMid } = getNormalizedBudgetRange(item)
      group.fullMid += itemMid
      if (isIncludedInLens(item, effectiveLens)) {
        group.simMin += itemMin
        group.simMax += itemMax
        group.simMid += itemMid
        group.simCount += 1
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.simMid !== a.simMid) return b.simMid - a.simMid
      return b.fullMid - a.fullMid
    })
  }, [budgetItems, effectiveLens])

  const compositionSlices: CostCategorySlice[] = useMemo(() => {
    const denom = simTotalMid > 0 ? simTotalMid : 1
    return categoryGroups
      .filter((g) => g.simMid > 0)
      .map((g) => ({
        category: g.category,
        midTotal: g.simMid,
        minTotal: g.simMin,
        maxTotal: g.simMax,
        percentage: (g.simMid / denom) * 100,
        itemCount: g.simCount
      }))
  }, [categoryGroups, simTotalMid])

  const flatBudgetOrder = useMemo(
    () => categoryGroups.flatMap((g) => g.items),
    [categoryGroups]
  )

  // Material groups by zoneName
  const zoneGroups = useMemo(() => {
    const map = new Map<
      string,
      { zoneName: string; items: MaterialItem[]; maxLeadTime: number }
    >()
    for (const m of materials) {
      const key = m.zoneName?.trim() || '未分区'
      let group = map.get(key)
      if (!group) {
        group = { zoneName: key, items: [], maxLeadTime: 0 }
        map.set(key, group)
      }
      group.items.push(m)
      if (m.leadTimeDays > group.maxLeadTime) {
        group.maxLeadTime = m.leadTimeDays
      }
    }
    return Array.from(map.values())
  }, [materials])

  const flatMaterialOrder = useMemo(
    () => zoneGroups.flatMap((g) => g.items),
    [zoneGroups]
  )

  const sortedMilestones = useMemo(
    () => [...milestones].sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent),
    [milestones]
  )

  // Mutations
  const updateBudgetItem = (id: string, patch: Partial<BudgetItem>): void => {
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        budgetItems: budgetItems.map((b) => (b.id === id ? { ...b, ...patch } : b))
      }
    })
  }

  const addBudgetItem = (): void => {
    const next: BudgetItem = {
      id: `bud-${Date.now()}`,
      category: '补充科目',
      name: '新增预算分项',
      spec: '',
      quantity: 1,
      unit: '项',
      unitPriceMin: 5000,
      unitPriceMax: 8000,
      priority: 'recommended',
      notes: ''
    }
    void updateProject({
      ...project,
      execution: { ...project.execution, budgetItems: [...budgetItems, next] }
    })
    setCollapsedCategories((prev) => ({ ...prev, [next.category]: false }))
    triggerFlash(next.id)
    setDrawerTarget({ kind: 'budget', id: next.id })
  }

  const removeBudgetItem = (id: string): void => {
    const idx = budgetItems.findIndex((b) => b.id === id)
    if (idx < 0) return
    const removed = budgetItems[idx]
    setDrawerTarget(null)
    void updateProject({
      ...project,
      execution: { ...project.execution, budgetItems: budgetItems.filter((b) => b.id !== id) }
    })
    notify(`已删除「${removed.name}」`, 'info', {
      label: '撤销',
      onClick: () => {
        const latest = useWorkspaceStore
          .getState()
          .projects.find((p) => p.id === project.id)
        if (!latest) return
        if (latest.execution.budgetItems.some((b) => b.id === removed.id)) return
        const restored = [...latest.execution.budgetItems]
        restored.splice(Math.min(idx, restored.length), 0, removed)
        void useWorkspaceStore.getState().updateProject({
          ...latest,
          execution: { ...latest.execution, budgetItems: restored }
        })
      }
    })
  }

  const updateMaterialItem = (id: string, patch: Partial<MaterialItem>): void => {
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        materials: materials.map((m) => (m.id === id ? { ...m, ...patch } : m))
      }
    })
  }

  const addMaterialItem = (): void => {
    const next: MaterialItem = {
      id: `mat-${Date.now()}`,
      zoneName: '主展区',
      itemName: '新增点位物料',
      category: '展示制作',
      dimensions: '待复尺',
      craftSpec: '阻燃木作烤漆 / UV亚克力',
      quantity: 1,
      unit: '套',
      reusable: project.eventType === 'roadshow',
      leadTimeDays: 7,
      estimatedUnitPrice: 8000,
      notes: ''
    }
    void updateProject({
      ...project,
      execution: { ...project.execution, materials: [...materials, next] }
    })
    setCollapsedZones((prev) => ({ ...prev, [next.zoneName]: false }))
    triggerFlash(next.id)
    setDrawerTarget({ kind: 'material', id: next.id })
  }

  const removeMaterialItem = (id: string): void => {
    const idx = materials.findIndex((m) => m.id === id)
    if (idx < 0) return
    const removed = materials[idx]
    setDrawerTarget(null)
    void updateProject({
      ...project,
      execution: { ...project.execution, materials: materials.filter((m) => m.id !== id) }
    })
    notify(`已删除「${removed.itemName}」`, 'info', {
      label: '撤销',
      onClick: () => {
        const latest = useWorkspaceStore
          .getState()
          .projects.find((p) => p.id === project.id)
        if (!latest) return
        if (latest.execution.materials.some((m) => m.id === removed.id)) return
        const restored = [...latest.execution.materials]
        restored.splice(Math.min(idx, restored.length), 0, removed)
        void useWorkspaceStore.getState().updateProject({
          ...latest,
          execution: { ...latest.execution, materials: restored }
        })
      }
    })
  }

  const updateMilestone = (id: string, patch: Partial<TimelineMilestone>): void => {
    const nextMilestones = milestones
      .map((m) => (m.id === id ? { ...m, ...patch } : m))
      .sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent)
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        milestones: nextMilestones
      }
    })
  }

  const addMilestone = (): void => {
    const fresh: TimelineMilestone = {
      id: `ms-${Date.now()}`,
      phase: '筹备执行',
      title: '新增关键节点',
      daysBeforeEvent: 10,
      ownerRole: 'AE',
      deliverable: '确认记录 / 验收单',
      riskWarning: ''
    }
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        milestones: [...milestones, fresh].sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent)
      }
    })
    triggerFlash(fresh.id)
    setDrawerTarget({ kind: 'milestone', id: fresh.id })
  }

  const removeMilestone = (id: string): void => {
    const idx = milestones.findIndex((m) => m.id === id)
    if (idx < 0) return
    const removed = milestones[idx]
    setDrawerTarget(null)
    void updateProject({
      ...project,
      execution: { ...project.execution, milestones: milestones.filter((m) => m.id !== id) }
    })
    notify(`已删除「${removed.title}」`, 'info', {
      label: '撤销',
      onClick: () => {
        const latest = useWorkspaceStore
          .getState()
          .projects.find((p) => p.id === project.id)
        if (!latest) return
        if (latest.execution.milestones.some((m) => m.id === removed.id)) return
        const restored = [...latest.execution.milestones, removed].sort(
          (a, b) => b.daysBeforeEvent - a.daysBeforeEvent
        )
        void useWorkspaceStore.getState().updateProject({
          ...latest,
          execution: { ...latest.execution, milestones: restored }
        })
      }
    })
  }

  const handleAddActive = (): void => {
    if (executionSubView === 'budget') addBudgetItem()
    else if (executionSubView === 'materials') addMaterialItem()
    else addMilestone()
  }

  const addLabel =
    executionSubView === 'budget'
      ? '新增分项'
      : executionSubView === 'materials'
        ? '新增物料'
        : '新增节点'

  // Up/Down arrow navigation between sibling items while drawer is open
  useEffect(() => {
    if (!drawerTarget) return

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      if (
        document.querySelector(
          '[data-modal-overlay], [data-library-overlay], [data-overflow-menu], [data-model-switcher]'
        )
      ) {
        return
      }

      const target = e.target as HTMLElement | null
      if (target) {
        const tag = target.tagName
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'radio' ||
          target.getAttribute('role') === 'tab'
        ) {
          return
        }
      }

      const delta = e.key === 'ArrowDown' ? 1 : -1
      if (drawerTarget.kind === 'budget' && flatBudgetOrder.length > 1) {
        const idx = flatBudgetOrder.findIndex((b) => b.id === drawerTarget.id)
        if (idx >= 0) {
          const next =
            flatBudgetOrder[(idx + delta + flatBudgetOrder.length) % flatBudgetOrder.length]
          e.preventDefault()
          setDrawerTarget({ kind: 'budget', id: next.id })
        }
      } else if (drawerTarget.kind === 'material' && flatMaterialOrder.length > 1) {
        const idx = flatMaterialOrder.findIndex((m) => m.id === drawerTarget.id)
        if (idx >= 0) {
          const next =
            flatMaterialOrder[
              (idx + delta + flatMaterialOrder.length) % flatMaterialOrder.length
            ]
          e.preventDefault()
          setDrawerTarget({ kind: 'material', id: next.id })
        }
      } else if (drawerTarget.kind === 'milestone' && sortedMilestones.length > 1) {
        const idx = sortedMilestones.findIndex((m) => m.id === drawerTarget.id)
        if (idx >= 0) {
          const next =
            sortedMilestones[
              (idx + delta + sortedMilestones.length) % sortedMilestones.length
            ]
          e.preventDefault()
          setDrawerTarget({ kind: 'milestone', id: next.id })
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerTarget, flatBudgetOrder, flatMaterialOrder, sortedMilestones])

  const activeBudget =
    drawerTarget?.kind === 'budget'
      ? budgetItems.find((b) => b.id === drawerTarget.id) || null
      : null
  const activeMaterial =
    drawerTarget?.kind === 'material'
      ? materials.find((m) => m.id === drawerTarget.id) || null
      : null
  const activeMilestone =
    drawerTarget?.kind === 'milestone'
      ? milestones.find((m) => m.id === drawerTarget.id) || null
      : null

  const activeBudgetRange = activeBudget ? getNormalizedBudgetRange(activeBudget) : null
  const activeBudgetSubtotalMin = activeBudgetRange?.min ?? 0
  const activeBudgetSubtotalMax = activeBudgetRange?.max ?? 0
  const activeBudgetMid = activeBudgetRange?.mid ?? 0
  const activeBudgetSharePct =
    activeBudget && simTotalMid > 0
      ? isIncludedInLens(activeBudget, effectiveLens)
        ? (activeBudgetMid / simTotalMid) * 100
        : 0
      : 0
  const activeBudgetRangeInvalid = activeBudget
    ? activeBudget.unitPriceMin > activeBudget.unitPriceMax
    : false

  const toggleCategory = (cat: string): void => {
    setCollapsedCategories((prev) => ({ ...prev, [cat]: !prev[cat] }))
  }

  const toggleZone = (zone: string): void => {
    setCollapsedZones((prev) => ({ ...prev, [zone]: !prev[zone] }))
  }

  const handleSelectCompositionCategory = (category: string): void => {
    setCollapsedCategories((prev) => ({ ...prev, [category]: false }))
    const el = document.querySelector<HTMLElement>(
      `[data-budget-category="${CSS.escape(category)}"]`
    )
    el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' })
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Sub-toolbar (Single Primary CTA) */}
      <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3">
        <SegmentedControl<ExecutionSubView>
          ariaLabel="落地执行子视图"
          value={executionSubView}
          onChange={setExecutionSubView}
          options={[
            { value: 'budget', label: '报价估算', count: budgetItems.length },
            { value: 'materials', label: '物料点位', count: materials.length },
            { value: 'timeline', label: '倒排框架', count: milestones.length }
          ]}
        />

        <div className="flex items-center gap-1.5 shrink-0">
          {hasData && (
            <>
              <button
                type="button"
                onClick={handleAddActive}
                className="ae-press ae-btn-secondary h-7 px-2.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1C1E23] text-[12px] text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-zinc-50 hover:bg-zinc-50 dark:hover:bg-[#23252C] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {addLabel}
              </button>

              <OverflowMenu
                label="落地框架更多操作"
                items={[
                  {
                    id: 'replan',
                    label: '重新拆解台账',
                    icon: <RefreshCw className="w-3.5 h-3.5" />,
                    disabled: isAgentRunning,
                    onSelect: () =>
                      void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
                  },
                  {
                    id: 'cut-15',
                    label: 'AI 压降预算 15%',
                    icon: <Sparkles className="w-3.5 h-3.5" />,
                    disabled: isAgentRunning,
                    onSelect: () =>
                      void runAgentTask({
                        projectId: project.id,
                        capability: 'execution_plan',
                        instruction:
                          '在保证核心视觉出片前提下，通过模块化复用与工艺替换，将整体预算压降约 15%'
                      })
                  },
                  {
                    id: 'audit',
                    label: 'AI 核价与漏项排查',
                    icon: <Bot className="w-3.5 h-3.5" />,
                    onSelect: () =>
                      openCopilotWithPrompt('请核查当前报价与物料台账的漏项与降本空间：')
                  }
                ]}
              />

              <button
                type="button"
                onClick={() => void exportProject('xlsx')}
                className="ae-btn-primary h-7 px-3 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                导出 Excel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Local Scroll Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 selectable">
        {!hasData ? (
          <div className="h-full flex flex-col items-center justify-center max-w-[560px] mx-auto space-y-8">
            <div className="text-center space-y-3">
              <div className="text-[14px] font-medium text-zinc-800 dark:text-zinc-200">
                尚未拆解报价与物料
              </div>
              <button
                type="button"
                disabled={isAgentRunning}
                onClick={() =>
                  void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
                }
                className="ae-btn-primary h-9 px-4 rounded-lg disabled:opacity-45 text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isReplanning ? '正在拆解…' : '拆解报价与物料'}</span>
              </button>
            </div>

            {/* Quiet static artifact silhouette (6% opacity, zero shimmer) */}
            <div
              aria-hidden="true"
              className="w-full space-y-4 opacity-[0.06] pointer-events-none select-none"
            >
              <div className="space-y-2">
                <div className="h-4 w-36 rounded-[2px] bg-zinc-900 dark:bg-zinc-100" />
                <div className="h-[6px] w-full rounded-[2px] bg-zinc-900 dark:bg-zinc-100" />
                <div className="flex justify-between">
                  <div className="h-2.5 w-8 rounded-[2px] bg-zinc-900 dark:bg-zinc-100" />
                  <div className="h-2.5 w-10 rounded-[2px] bg-zinc-900 dark:bg-zinc-100" />
                  <div className="h-2.5 w-10 rounded-[2px] bg-zinc-900 dark:bg-zinc-100" />
                </div>
              </div>
              <div className="border-t border-zinc-900 dark:border-zinc-100 divide-y divide-zinc-900 dark:divide-zinc-100">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="py-3 flex items-center justify-between gap-6">
                    <div
                      className="h-3 rounded-[2px] bg-zinc-900 dark:bg-zinc-100"
                      style={{ width: `${46 - idx * 7}%` }}
                    />
                    <div className="h-3 w-24 rounded-[2px] bg-zinc-900 dark:bg-zinc-100" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-[960px] mx-auto space-y-5">
            {/* Precision Drafting Budget Ruler (Compact summary readout on timeline sub-view) */}
            {executionSubView === 'timeline' ? (
              (() => {
                const safeMax = Math.max(0, simTotalMin, simTotalMax)
                const hasBudget = project.budgetMax > 0
                const safeBudgetMax = hasBudget ? project.budgetMax : 0
                const safeBudgetMin = hasBudget
                  ? Math.max(0, Math.min(project.budgetMin, project.budgetMax))
                  : 0
                const diff = hasBudget ? safeBudgetMax - safeMax : 0
                const statusLabel = !hasBudget
                  ? '未设目标上限'
                  : diff < 0
                    ? `超支 ${formatWanShort(-diff)}`
                    : diff <= safeBudgetMax * 0.08
                      ? `贴线 · 余量 ${formatWanShort(diff)}`
                      : `余量 ${formatWanShort(diff)}`
                const statusTone = !hasBudget
                  ? 'text-zinc-500 dark:text-zinc-400'
                  : diff < 0
                    ? 'text-rose-600 dark:text-rose-400 font-medium'
                    : diff <= safeBudgetMax * 0.08
                      ? 'text-amber-600 dark:text-amber-400 font-medium'
                      : 'text-[#225d4e] dark:text-[#5cb89e] font-medium'

                return (
                  <div className="pb-3 border-b border-black/[0.07] dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setExecutionSubView('budget')}
                      title="切回报价估算查看完整标尺"
                      className="ae-press group inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] tabular-nums text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                    >
                      <span>
                        估算预算{' '}
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          {formatRangeCompact(simTotalMin, simTotalMax)}
                        </span>
                      </span>
                      {hasBudget && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>目标 {formatRangeCompact(safeBudgetMin, safeBudgetMax)}</span>
                          <span aria-hidden="true">·</span>
                          <span className={statusTone}>{statusLabel}</span>
                        </>
                      )}
                      {simLens !== 'all' && (
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          · 模拟视图
                        </span>
                      )}
                      <ChevronRight className="w-3.5 h-3.5 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                    </button>
                  </div>
                )
              })()
            ) : (
              <div className="pb-4 border-b border-black/[0.07] dark:border-white/[0.08] space-y-4">
                <BudgetRuler
                  totalMin={simTotalMin}
                  totalMax={simTotalMax}
                  budgetMin={project.budgetMin}
                  budgetMax={project.budgetMax}
                  baselineMin={simLens !== 'all' ? allTotalMin : undefined}
                  baselineMax={simLens !== 'all' ? allTotalMax : undefined}
                  isSimulating={simLens !== 'all'}
                  summaryNotes={summaryNotes}
                  isReplanning={isReplanning}
                />

                {executionSubView === 'budget' && (
                  <CostCompositionBar
                    slices={compositionSlices}
                    hoveredCategory={hoveredCategory}
                    onHoverCategory={setHoveredCategory}
                    onSelectCategory={handleSelectCompositionCategory}
                  />
                )}
              </div>
            )}

            {/* Active Tab Content */}
            <div
              className={`transition-opacity duration-200 ${
                isReplanning ? 'opacity-60 pointer-events-none' : 'opacity-100'
              }`}
            >
              {/* TAB 1: GROUPED BUDGET LEDGER */}
              {executionSubView === 'budget' && (
                <div className="space-y-3">
                  {/* Simulation Lens Control (Pure View State) */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                      按科目汇总 · 点击行编辑明细
                    </div>
                    <div className="flex items-center gap-3">
                      <SegmentedControl<SimulationLens>
                        size="xs"
                        semantics="radio"
                        ariaLabel="压降模拟镜头"
                        value={simLens}
                        onChange={setSimLens}
                        options={[
                          { value: 'all', label: '全部' },
                          { value: 'no-optional', label: '去掉备选' },
                          { value: 'must-only', label: '仅必选' }
                        ]}
                      />
                    </div>
                  </div>

                  {/* Column Headers */}
                  <div className="min-w-[660px] grid grid-cols-[minmax(0,1fr)_84px_190px_48px] items-center px-2 py-2 border-b border-black/[0.07] dark:border-white/[0.08] text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                    <span>费用分项</span>
                    <span className="text-right">数量</span>
                    <span className="text-right">小计区间</span>
                    <span className="text-right">等级</span>
                  </div>

                  {/* Category Groups */}
                  <div className="min-w-[660px] divide-y divide-black/[0.07] dark:divide-white/[0.08]">
                    {categoryGroups.map((group) => {
                      const isCollapsed = Boolean(collapsedCategories[group.category])
                      const groupPct =
                        simTotalMid > 0 && group.simMid > 0
                          ? (group.simMid / simTotalMid) * 100
                          : 0
                      const isCatHighlighted = hoveredCategory === group.category
                      const isCatDimmed = Boolean(hoveredCategory && !isCatHighlighted)

                      return (
                        <div
                          key={group.category}
                          data-budget-category={group.category}
                          className={`transition-opacity duration-150 ${
                            isCatDimmed ? 'opacity-45' : 'opacity-100'
                          }`}
                        >
                          {/* Collapsible Category Header */}
                          <button
                            type="button"
                            onClick={() => toggleCategory(group.category)}
                            onMouseEnter={() => setHoveredCategory(group.category)}
                            onMouseLeave={() => setHoveredCategory(null)}
                            onFocus={() => setHoveredCategory(group.category)}
                            onBlur={() => setHoveredCategory(null)}
                            aria-expanded={!isCollapsed}
                            className={`w-full px-2 py-2 flex items-center justify-between gap-4 text-left transition-colors ${
                              isCatHighlighted
                                ? 'bg-[#225d4e]/[0.05] dark:bg-emerald-400/[0.07]'
                                : 'bg-black/[0.018] dark:bg-white/[0.02] hover:bg-black/[0.035] dark:hover:bg-white/[0.04]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-zinc-700 dark:text-zinc-200 min-w-0">
                              <ChevronRight
                                className={`w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 transition-transform duration-200 shrink-0 ${
                                  isCollapsed ? 'rotate-0' : 'rotate-90'
                                }`}
                              />
                              <span className="truncate">{group.category}</span>
                              <span className="text-[11px] font-normal tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                                {group.items.length} 项
                              </span>
                            </span>

                            <span className="inline-flex items-center gap-3 text-[11.5px] tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                              <span>
                                {group.simCount === 0
                                  ? '已排除'
                                  : `${formatWanShort(group.simMin)}–${formatWanShort(group.simMax)}`}
                              </span>
                              <span className="w-10 text-right font-medium text-zinc-600 dark:text-zinc-300">
                                {group.simCount === 0 ? '0%' : `${groupPct.toFixed(0)}%`}
                              </span>
                            </span>
                          </button>

                          {/* Collapsible Rows */}
                          <div className="ae-collapse" data-open={!isCollapsed}>
                            <div>
                              <div className="divide-y divide-black/[0.055] dark:divide-white/[0.06]">
                                {group.items.map((item) => {
                                  const included = isIncludedInLens(item, effectiveLens)
                                  const {
                                    min: itemMin,
                                    max: itemMax,
                                    mid: itemMid
                                  } = getNormalizedBudgetRange(item)
                                  const inkRatio =
                                    included && simTotalMid > 0
                                      ? Math.min(100, Math.max(0, (itemMid / simTotalMid) * 100))
                                      : 0
                                  const pMeta = PRIORITY_META[item.priority]
                                  const isOptional = item.priority === 'optional'
                                  const isSelected =
                                    drawerTarget?.kind === 'budget' && drawerTarget.id === item.id
                                  const isFlashed = flashedId === item.id

                                  return (
                                    <div
                                      key={item.id}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() =>
                                        setDrawerTarget({ kind: 'budget', id: item.id })
                                      }
                                      onMouseEnter={() => setHoveredCategory(group.category)}
                                      onMouseLeave={() => setHoveredCategory(null)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault()
                                          setDrawerTarget({ kind: 'budget', id: item.id })
                                        }
                                      }}
                                      className={`ae-row group grid grid-cols-[minmax(0,1fr)_84px_190px_48px] items-center px-2 py-2.5 text-[13px] cursor-pointer transition-opacity duration-200 ${
                                        isFlashed ? 'ae-row-flash' : ''
                                      } ${
                                        isSelected
                                          ? 'bg-[#225d4e]/[0.06] dark:bg-emerald-400/[0.08]'
                                          : 'hover:bg-black/[0.024] dark:hover:bg-white/[0.03]'
                                      } ${included ? 'opacity-100' : 'opacity-40'} ${
                                        isOptional ? 'text-zinc-500 dark:text-zinc-400' : ''
                                      }`}
                                    >
                                      <div className="min-w-0 pr-4 pl-5">
                                        <span
                                          className={`block truncate transition-colors ${
                                            isOptional
                                              ? 'text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-800 dark:group-hover:text-zinc-200'
                                              : 'font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300'
                                          } ${!included ? 'line-through decoration-zinc-400/70' : ''}`}
                                        >
                                          {item.name}
                                        </span>
                                      </div>

                                      <div className="text-right tabular-nums text-[12.5px] text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                                        {item.quantity} {item.unit}
                                      </div>

                                      <div className="text-right pl-3 flex flex-col items-end gap-1">
                                        <span
                                          className={`font-mono text-[12.5px] tabular-nums whitespace-nowrap ${
                                            isOptional
                                              ? 'text-zinc-500 dark:text-zinc-400'
                                              : 'text-zinc-900 dark:text-zinc-100'
                                          } ${!included ? 'line-through decoration-zinc-400/70' : ''}`}
                                        >
                                          ¥{itemMin.toLocaleString('zh-CN')} – ¥
                                          {itemMax.toLocaleString('zh-CN')}
                                        </span>
                                        {/* Tufte data-ink hairline proportional bar */}
                                        <span
                                          aria-hidden="true"
                                          className="flex justify-end h-[2px] w-full max-w-[140px] bg-black/[0.04] dark:bg-white/[0.05] rounded-full overflow-hidden"
                                        >
                                          <span
                                            style={{
                                              width: `${inkRatio}%`,
                                              transition: 'width 240ms var(--ease-move)'
                                            }}
                                            className="block h-full bg-[#225d4e]/35 dark:bg-emerald-400/35"
                                          />
                                        </span>
                                      </div>

                                      <div className="text-right">
                                        <span
                                          title={pMeta.label}
                                          aria-label={pMeta.label}
                                          className={`text-[13px] leading-none select-none ${pMeta.glyphClass}`}
                                        >
                                          {pMeta.glyph}
                                        </span>
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: ZONE-GROUPED MATERIALS LIST */}
              {executionSubView === 'materials' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    <span>按展区分组 · 工期条按本组最长工期归一化</span>
                    {daysUntilEvent !== null && (
                      <span className="tabular-nums">
                        {daysUntilEvent >= 0
                          ? `距开展 D-${daysUntilEvent}`
                          : `已过开展日 ${Math.abs(daysUntilEvent)} 天`}
                      </span>
                    )}
                  </div>

                  {/* Column Headers */}
                  <div className="min-w-[660px] grid grid-cols-[minmax(0,1fr)_140px_76px_132px_48px] items-center px-2 py-2 border-b border-black/[0.07] dark:border-white/[0.08] text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                    <span>物料名称</span>
                    <span>尺寸</span>
                    <span className="text-right">数量</span>
                    <span className="text-right pr-2">工期</span>
                    <span className="text-right">复用</span>
                  </div>

                  <div className="min-w-[660px] divide-y divide-black/[0.07] dark:divide-white/[0.08]">
                    {zoneGroups.map((group) => {
                      const isCollapsed = Boolean(collapsedZones[group.zoneName])
                      const maxLead = Math.max(1, group.maxLeadTime)

                      return (
                        <div key={group.zoneName}>
                          <button
                            type="button"
                            onClick={() => toggleZone(group.zoneName)}
                            aria-expanded={!isCollapsed}
                            className="w-full px-2 py-2 flex items-center justify-between gap-4 text-left bg-black/[0.018] dark:bg-white/[0.02] hover:bg-black/[0.035] dark:hover:bg-white/[0.04] transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-zinc-700 dark:text-zinc-200 min-w-0">
                              <ChevronRight
                                className={`w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 transition-transform duration-200 shrink-0 ${
                                  isCollapsed ? 'rotate-0' : 'rotate-90'
                                }`}
                              />
                              <span className="truncate">{group.zoneName}</span>
                              <span className="text-[11px] font-normal tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                                {group.items.length} 件 · 最长工期 {group.maxLeadTime} 天
                              </span>
                            </span>
                          </button>

                          <div className="ae-collapse" data-open={!isCollapsed}>
                            <div>
                              <div className="divide-y divide-black/[0.055] dark:divide-white/[0.06]">
                                {group.items.map((m) => {
                                  const leadRatio = Math.min(
                                    100,
                                    Math.max(8, (m.leadTimeDays / maxLead) * 100)
                                  )
                                  const isLate =
                                    daysUntilEvent !== null && m.leadTimeDays > daysUntilEvent
                                  const isSelected =
                                    drawerTarget?.kind === 'material' && drawerTarget.id === m.id
                                  const isFlashed = flashedId === m.id

                                  return (
                                    <div
                                      key={m.id}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() =>
                                        setDrawerTarget({ kind: 'material', id: m.id })
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault()
                                          setDrawerTarget({ kind: 'material', id: m.id })
                                        }
                                      }}
                                      className={`ae-row group grid grid-cols-[minmax(0,1fr)_140px_76px_132px_48px] items-center px-2 py-2.5 text-[13px] cursor-pointer ${
                                        isFlashed ? 'ae-row-flash' : ''
                                      } ${
                                        isSelected
                                          ? 'bg-[#225d4e]/[0.06] dark:bg-emerald-400/[0.08]'
                                          : 'hover:bg-black/[0.024] dark:hover:bg-white/[0.03]'
                                      }`}
                                    >
                                      <div className="min-w-0 pr-4 pl-5 flex flex-col justify-center">
                                        <span className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate transition-colors">
                                          {m.itemName}
                                        </span>
                                        {daysUntilEvent !== null &&
                                          (isLate ? (
                                            <span className="text-[11px] text-rose-600 dark:text-rose-400 tabular-nums leading-tight mt-0.5">
                                              按常规工期已来不及
                                            </span>
                                          ) : (
                                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums leading-tight mt-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150">
                                              需在 D-{m.leadTimeDays} 前下单
                                            </span>
                                          ))}
                                      </div>

                                      <div className="font-mono text-[12px] text-zinc-500 dark:text-zinc-400 truncate pr-2">
                                        {m.dimensions}
                                      </div>

                                      <div className="text-right tabular-nums text-[12.5px] text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                                        {m.quantity} {m.unit}
                                      </div>

                                      <div className="pr-2 flex flex-col items-end gap-1">
                                        <span
                                          className={`text-[12.5px] tabular-nums whitespace-nowrap ${
                                            isLate
                                              ? 'text-rose-600 dark:text-rose-400 font-medium'
                                              : 'text-zinc-700 dark:text-zinc-200'
                                          }`}
                                        >
                                          {m.leadTimeDays} 天
                                        </span>
                                        <span
                                          aria-hidden="true"
                                          className="flex justify-end h-[2px] w-20 bg-black/[0.06] dark:bg-white/[0.08] rounded-full overflow-hidden"
                                        >
                                          <span
                                            style={{
                                              width: `${leadRatio}%`,
                                              transition: 'width 240ms var(--ease-move)'
                                            }}
                                            className={`block h-full ${
                                              isLate
                                                ? 'bg-rose-500/80 dark:bg-rose-400/80'
                                                : 'bg-[#225d4e]/55 dark:bg-emerald-400/55'
                                            }`}
                                          />
                                        </span>
                                      </div>

                                      <div className="flex justify-end">
                                        {m.reusable ? (
                                          <span
                                            title="可多城复用"
                                            aria-label="可多城复用"
                                            className="inline-flex text-[#225d4e] dark:text-emerald-400"
                                          >
                                            <Repeat className="w-3.5 h-3.5" strokeWidth={1.75} />
                                          </span>
                                        ) : (
                                          <span
                                            aria-label="单次使用"
                                            className="text-[11px] text-zinc-400 dark:text-zinc-600 select-none"
                                          >
                                            —
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: ARCHITECTURAL VERTICAL TIMELINE RAIL */}
              {executionSubView === 'timeline' && (
                <TimelineRail
                  milestones={milestones}
                  targetDate={project.targetDate}
                  activeId={drawerTarget?.kind === 'milestone' ? drawerTarget.id : null}
                  flashedId={flashedId}
                  onSelectMilestone={(id) => setDrawerTarget({ kind: 'milestone', id })}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Unified Right Slide-Over Editor Drawer */}
      <SlideOverDrawer
        open={Boolean(activeBudget || activeMaterial || activeMilestone)}
        title={
          activeBudget
            ? activeBudget.name
            : activeMaterial
              ? activeMaterial.itemName
              : activeMilestone?.title || '编辑明细'
        }
        subtitle={
          activeBudget
            ? activeBudget.category
            : activeMaterial
              ? activeMaterial.zoneName
              : activeMilestone?.phase
        }
        widthClass="w-[440px]"
        onClose={() => setDrawerTarget(null)}
        headerActions={
          <button
            type="button"
            onClick={() => {
              if (activeBudget) removeBudgetItem(activeBudget.id)
              else if (activeMaterial) removeMaterialItem(activeMaterial.id)
              else if (activeMilestone) removeMilestone(activeMilestone.id)
            }}
            aria-label="删除此条"
            title="删除（支持 Toast 撤销）"
            className="ae-press w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        }
      >
        {activeBudget && (
          <div className="space-y-4 text-[12.5px]">
            {/* Sticky live subtotal strip */}
            <div className="-mx-5 -mt-5 mb-2 px-5 py-2.5 border-b border-black/[0.07] dark:border-white/[0.08] bg-zinc-50/90 dark:bg-[#141518] flex items-center justify-between gap-2 text-[12px] tabular-nums sticky top-0 z-10 backdrop-blur-sm">
              <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                小计 ¥{activeBudgetSubtotalMin.toLocaleString('zh-CN')}–¥
                {activeBudgetSubtotalMax.toLocaleString('zh-CN')}
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                {isIncludedInLens(activeBudget, effectiveLens)
                  ? `占总价 ${activeBudgetSharePct.toFixed(1)}%`
                  : '当前模拟已排除'}
              </span>
            </div>

            <Field label="科目分类">
              <input
                value={activeBudget.category}
                onChange={(e) => updateBudgetItem(activeBudget.id, { category: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <Field label="费用名称">
              <input
                data-autofocus
                value={activeBudget.name}
                onChange={(e) => updateBudgetItem(activeBudget.id, { name: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <Field label="规格与含项说明">
              <textarea
                rows={3}
                value={activeBudget.spec}
                onChange={(e) => updateBudgetItem(activeBudget.id, { spec: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="数量">
                <input
                  type="number"
                  min={1}
                  value={activeBudget.quantity}
                  onChange={(e) =>
                    updateBudgetItem(activeBudget.id, { quantity: Number(e.target.value) || 1 })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400 tabular-nums"
                />
              </Field>
              <Field label="单位">
                <input
                  value={activeBudget.unit}
                  onChange={(e) => updateBudgetItem(activeBudget.id, { unit: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
                />
              </Field>
            </div>

            {/* Combined single-row price range input */}
            <div className="space-y-1">
              <span className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                单价区间 (¥)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step={1000}
                  aria-label="单价下限"
                  value={activeBudget.unitPriceMin}
                  onChange={(e) =>
                    updateBudgetItem(activeBudget.id, {
                      unitPriceMin: Math.max(0, Number(e.target.value) || 0)
                    })
                  }
                  className={`flex-1 min-w-0 px-3 py-1.5 rounded-lg border bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums ${
                    activeBudgetRangeInvalid
                      ? 'border-rose-500/70 dark:border-rose-400/70'
                      : 'border-black/[0.1] dark:border-white/[0.12] focus:border-[#225d4e] dark:focus:border-emerald-400'
                  }`}
                />
                <span className="text-zinc-500 dark:text-zinc-400 shrink-0">–</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  aria-label="单价上限"
                  value={activeBudget.unitPriceMax}
                  onChange={(e) =>
                    updateBudgetItem(activeBudget.id, {
                      unitPriceMax: Math.max(0, Number(e.target.value) || 0)
                    })
                  }
                  className={`flex-1 min-w-0 px-3 py-1.5 rounded-lg border bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums ${
                    activeBudgetRangeInvalid
                      ? 'border-rose-500/70 dark:border-rose-400/70'
                      : 'border-black/[0.1] dark:border-white/[0.12] focus:border-[#225d4e] dark:focus:border-emerald-400'
                  }`}
                />
              </div>
              {activeBudgetRangeInvalid && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                  单价下限高于上限，请核对
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                优先级
              </span>
              <SegmentedControl<BudgetItem['priority']>
                fullWidth
                semantics="radio"
                ariaLabel="预算分项优先级"
                value={activeBudget.priority}
                onChange={(val) => updateBudgetItem(activeBudget.id, { priority: val })}
                options={[
                  { value: 'must', label: '必选' },
                  { value: 'recommended', label: '推荐' },
                  { value: 'optional', label: '备选' }
                ]}
              />
            </div>

            <Field label="备注">
              <textarea
                rows={2}
                value={activeBudget.notes}
                onChange={(e) => updateBudgetItem(activeBudget.id, { notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>

            <div className="pt-2 text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
              <span>↑ ↓ 切换相邻分项</span>
              <span>Esc 关闭</span>
            </div>
          </div>
        )}

        {activeMaterial && (
          <div className="space-y-4 text-[12.5px]">
            <div className="grid grid-cols-2 gap-3">
              <Field label="所属分区">
                <input
                  value={activeMaterial.zoneName}
                  onChange={(e) =>
                    updateMaterialItem(activeMaterial.id, { zoneName: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
                />
              </Field>
              <Field label="参考尺寸">
                <input
                  value={activeMaterial.dimensions}
                  onChange={(e) =>
                    updateMaterialItem(activeMaterial.id, { dimensions: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none font-mono focus:border-[#225d4e] dark:focus:border-emerald-400"
                />
              </Field>
            </div>
            <Field label="物料名称">
              <input
                data-autofocus
                value={activeMaterial.itemName}
                onChange={(e) =>
                  updateMaterialItem(activeMaterial.id, { itemName: e.target.value })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <Field label="材质与工艺说明">
              <textarea
                rows={3}
                value={activeMaterial.craftSpec}
                onChange={(e) =>
                  updateMaterialItem(activeMaterial.id, { craftSpec: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="数量">
                <input
                  type="number"
                  min={1}
                  value={activeMaterial.quantity}
                  onChange={(e) =>
                    updateMaterialItem(activeMaterial.id, { quantity: Number(e.target.value) || 1 })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400 tabular-nums"
                />
              </Field>
              <Field label="单位">
                <input
                  value={activeMaterial.unit}
                  onChange={(e) => updateMaterialItem(activeMaterial.id, { unit: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
                />
              </Field>
              <Field label="工期 (天)">
                <input
                  type="number"
                  min={1}
                  value={activeMaterial.leadTimeDays}
                  onChange={(e) =>
                    updateMaterialItem(activeMaterial.id, {
                      leadTimeDays: Number(e.target.value) || 1
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400 tabular-nums"
                />
              </Field>
            </div>
            <div className="flex items-center justify-between py-2.5 border-y border-black/[0.06] dark:border-white/[0.07]">
              <span className="text-zinc-800 dark:text-zinc-200">支持多城巡展复用</span>
              <Switch
                checked={activeMaterial.reusable}
                onChange={(checked) =>
                  updateMaterialItem(activeMaterial.id, { reusable: checked })
                }
                ariaLabel="支持多城巡展复用"
              />
            </div>
            <Field label="执行备注">
              <textarea
                rows={2}
                value={activeMaterial.notes}
                onChange={(e) => updateMaterialItem(activeMaterial.id, { notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <div className="pt-2 text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
              <span>↑ ↓ 切换相邻物料</span>
              <span>Esc 关闭</span>
            </div>
          </div>
        )}

        {activeMilestone && (
          <div className="space-y-4 text-[12.5px]">
            <div className="grid grid-cols-2 gap-3">
              <Field label="提前天数 (D-)">
                <input
                  type="number"
                  min={0}
                  value={activeMilestone.daysBeforeEvent}
                  onChange={(e) =>
                    updateMilestone(activeMilestone.id, {
                      daysBeforeEvent: Math.max(0, Number(e.target.value) || 0)
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400 tabular-nums"
                />
              </Field>
              <Field label="负责角色">
                <input
                  value={activeMilestone.ownerRole}
                  onChange={(e) =>
                    updateMilestone(activeMilestone.id, { ownerRole: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
                />
              </Field>
            </div>
            <Field label="所属阶段">
              <input
                value={activeMilestone.phase}
                onChange={(e) => updateMilestone(activeMilestone.id, { phase: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <Field label="节点名称">
              <input
                data-autofocus
                value={activeMilestone.title}
                onChange={(e) => updateMilestone(activeMilestone.id, { title: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <Field label="关键交付物">
              <textarea
                rows={2}
                value={activeMilestone.deliverable}
                onChange={(e) =>
                  updateMilestone(activeMilestone.id, { deliverable: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <Field label="风险预警">
              <textarea
                rows={2}
                value={activeMilestone.riskWarning}
                onChange={(e) =>
                  updateMilestone(activeMilestone.id, { riskWarning: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e] dark:focus:border-emerald-400"
              />
            </Field>
            <div className="pt-2 text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
              <span>↑ ↓ 切换相邻节点 · 改天数自动重排</span>
              <span>Esc 关闭</span>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  )
}

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block space-y-1">
    <span className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
    {children}
  </label>
)
