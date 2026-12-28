import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  Download,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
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
import { SlideOverDrawer } from '../../components/ui/SlideOverDrawer'
import { useWorkspaceStore } from '../../store/useWorkspaceStore'

function formatCalendarDate(targetDate: string, daysBeforeEvent: number): string {
  if (!targetDate) return '待定'
  const dt = new Date(targetDate)
  if (Number.isNaN(dt.getTime())) return '待定'
  dt.setDate(dt.getDate() - daysBeforeEvent)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

interface ExecutionViewProps {
  project: Project
}

type DrawerTarget =
  | { kind: 'budget'; id: string }
  | { kind: 'material'; id: string }
  | { kind: 'milestone'; id: string }
  | null

export const ExecutionView: React.FC<ExecutionViewProps> = ({ project }) => {
  const {
    executionSubView,
    setExecutionSubView,
    updateProject,
    runAgentTask,
    openCopilotWithPrompt,
    isAgentRunning,
    exportProject
  } = useWorkspaceStore()

  const [drawerTarget, setDrawerTarget] = useState<DrawerTarget>(null)

  useEffect(() => {
    setDrawerTarget(null)
  }, [project.id])

  const { materials, budgetItems, milestones, summaryNotes } = project.execution
  const totalMin = budgetItems.reduce((sum, i) => sum + i.quantity * i.unitPriceMin, 0)
  const totalMax = budgetItems.reduce((sum, i) => sum + i.quantity * i.unitPriceMax, 0)
  const overBudget = totalMax > project.budgetMax
  const tightBudget = !overBudget && totalMax > project.budgetMax * 0.92
  const budgetUsagePct =
    project.budgetMax > 0 ? Math.min(130, Math.round((totalMax / project.budgetMax) * 100)) : 0
  const hasData = budgetItems.length > 0 || materials.length > 0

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
    setDrawerTarget({ kind: 'budget', id: next.id })
  }

  const removeBudgetItem = (id: string): void => {
    setDrawerTarget(null)
    void updateProject({
      ...project,
      execution: { ...project.execution, budgetItems: budgetItems.filter((b) => b.id !== id) }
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
    setDrawerTarget({ kind: 'material', id: next.id })
  }

  const removeMaterialItem = (id: string): void => {
    setDrawerTarget(null)
    void updateProject({
      ...project,
      execution: { ...project.execution, materials: materials.filter((m) => m.id !== id) }
    })
  }

  const updateMilestone = (id: string, patch: Partial<TimelineMilestone>): void => {
    void updateProject({
      ...project,
      execution: {
        ...project.execution,
        milestones: milestones.map((m) => (m.id === id ? { ...m, ...patch } : m))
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
    setDrawerTarget({ kind: 'milestone', id: fresh.id })
  }

  const removeMilestone = (id: string): void => {
    setDrawerTarget(null)
    void updateProject({
      ...project,
      execution: { ...project.execution, milestones: milestones.filter((m) => m.id !== id) }
    })
  }

  const handleAddActive = (): void => {
    if (executionSubView === 'budget') addBudgetItem()
    else if (executionSubView === 'materials') addMaterialItem()
    else addMilestone()
  }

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

  const tabs: Array<{ key: ExecutionSubView; label: string; count: number }> = [
    { key: 'budget', label: '报价估算', count: budgetItems.length },
    { key: 'materials', label: '物料点位', count: materials.length },
    { key: 'timeline', label: '倒排框架', count: milestones.length }
  ]

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#111214]">
      {/* Fixed Slim Sub-toolbar (1 Primary CTA) */}
      <div className="h-11 shrink-0 px-5 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-[#141518] flex items-center justify-between gap-3">
        <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.045] dark:bg-white/[0.06] text-[12px]">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setExecutionSubView(t.key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                executionSubView === t.key
                  ? 'bg-white dark:bg-[#23252B] text-zinc-900 dark:text-zinc-100 font-medium'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <span>{t.label}</span>
              <span className="text-[11px] tabular-nums opacity-60">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasData && (
            <>
              <button
                type="button"
                onClick={handleAddActive}
                className="h-7 px-2.5 rounded-md text-[12px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                新增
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
                className="h-7 px-3 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors"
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
          <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-4">
            <Layers className="w-7 h-7 text-zinc-400 opacity-50" />
            <div className="text-[14px] font-medium text-zinc-800 dark:text-zinc-200">
              尚未拆解初始报价与物料
            </div>
            <button
              type="button"
              disabled={isAgentRunning}
              onClick={() =>
                void runAgentTask({ projectId: project.id, capability: 'execution_plan' })
              }
              className="h-9 px-4 rounded-lg bg-[#225d4e] hover:bg-[#1b4b3e] disabled:opacity-45 text-white text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              {isAgentRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              拆解报价与物料
            </button>
          </div>
        ) : (
          <div className="max-w-[1060px] mx-auto space-y-6">
            {/* Flat Hairline Budget Summary Strip (Zero Card Shadow, Strict tabular-nums) */}
            <div className="pb-4 border-b border-black/[0.07] dark:border-white/[0.08] flex flex-wrap items-baseline justify-between gap-4">
              <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
                <div>
                  <div className="text-[11px] text-zinc-400">估算总预算</div>
                  <div className="text-[20px] font-semibold tabular-nums tracking-tight text-zinc-900 dark:text-zinc-50 mt-0.5">
                    ¥{totalMin.toLocaleString()} – ¥{totalMax.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-400">目标预算</div>
                  <div className="text-[14px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300 mt-0.5">
                    ¥{(project.budgetMin / 10000).toFixed(0)}万 – ¥
                    {(project.budgetMax / 10000).toFixed(0)}万
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-400">占比状态</div>
                  <div
                    className={`text-[13px] font-medium tabular-nums mt-0.5 ${
                      overBudget
                        ? 'text-rose-600 dark:text-rose-400'
                        : tightBudget
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#225d4e] dark:text-emerald-300'
                    }`}
                  >
                    {overBudget ? '超出上限' : tightBudget ? '接近上限' : '安全区间'} ({budgetUsagePct}%)
                  </div>
                </div>
              </div>

              {summaryNotes && (
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400 max-w-md line-clamp-2">
                  {summaryNotes}
                </p>
              )}
            </div>

            {/* TAB 1: HAIRLINE BUDGET TABLE (Click row -> SlideOverDrawer) */}
            {executionSubView === 'budget' && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-black/[0.07] dark:border-white/[0.08] text-[11.5px] text-zinc-400">
                      <th className="py-2 pr-4 font-medium">费用分项</th>
                      <th className="py-2 px-3 font-medium w-[70px] text-right">数量</th>
                      <th className="py-2 px-3 font-medium w-[170px] text-right">小计区间</th>
                      <th className="py-2 pl-3 font-medium w-[80px] text-right">优先级</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                    {budgetItems.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => setDrawerTarget({ kind: 'budget', id: item.id })}
                        className="group cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate">
                              {item.name}
                            </span>
                            <span className="text-[11.5px] text-zinc-400 shrink-0">
                              {item.category}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-zinc-600 dark:text-zinc-300">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          ¥{(item.quantity * item.unitPriceMin).toLocaleString()} – ¥
                          {(item.quantity * item.unitPriceMax).toLocaleString()}
                        </td>
                        <td className="py-3 pl-3 text-right text-[12px]">
                          <span
                            className={
                              item.priority === 'must'
                                ? 'text-[#225d4e] dark:text-emerald-300 font-medium'
                                : item.priority === 'recommended'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-zinc-400'
                            }
                          >
                            {item.priority === 'must'
                              ? '必选'
                              : item.priority === 'recommended'
                                ? '推荐'
                                : '备选'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 2: HAIRLINE MATERIALS TABLE */}
            {executionSubView === 'materials' && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-black/[0.07] dark:border-white/[0.08] text-[11.5px] text-zinc-400">
                      <th className="py-2 pr-4 font-medium">物料与分区</th>
                      <th className="py-2 px-3 font-medium w-[150px]">尺寸</th>
                      <th className="py-2 px-3 font-medium w-[80px] text-right">数量</th>
                      <th className="py-2 px-3 font-medium w-[80px] text-right">工期</th>
                      <th className="py-2 pl-3 font-medium w-[80px] text-right">复用</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                    {materials.map((m) => (
                      <tr
                        key={m.id}
                        onClick={() => setDrawerTarget({ kind: 'material', id: m.id })}
                        className="group cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate">
                              {m.itemName}
                            </span>
                            <span className="text-[11.5px] text-zinc-400 shrink-0">
                              {m.zoneName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[12.5px] text-zinc-500 dark:text-zinc-400 truncate">
                          {m.dimensions}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                          {m.quantity} {m.unit}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                          {m.leadTimeDays} 天
                        </td>
                        <td className="py-3 pl-3 text-right text-[12px]">
                          <span
                            className={
                              m.reusable
                                ? 'text-[#225d4e] dark:text-emerald-300'
                                : 'text-zinc-400'
                            }
                          >
                            {m.reusable ? '可复用' : '单次'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 3: HAIRLINE TIMELINE RAIL */}
            {executionSubView === 'timeline' && (
              <div className="max-w-[820px] border-t border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {milestones.map((ms) => (
                  <div
                    key={ms.id}
                    onClick={() => setDrawerTarget({ kind: 'milestone', id: ms.id })}
                    className="group py-3.5 px-1 flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <span className="w-12 font-mono text-[12px] font-semibold tabular-nums text-[#225d4e] dark:text-emerald-300 shrink-0">
                        D-{ms.daysBeforeEvent}
                      </span>
                      <span className="text-[12px] font-mono tabular-nums text-zinc-400 w-24 shrink-0">
                        {formatCalendarDate(project.targetDate, ms.daysBeforeEvent)}
                      </span>
                      <span className="text-[13.5px] font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#225d4e] dark:group-hover:text-emerald-300 truncate">
                        {ms.title}
                      </span>
                      {ms.riskWarning && (
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-amber-500 shrink-0"
                          aria-label={ms.riskWarning}
                        />
                      )}
                    </div>

                    <div className="flex items-center gap-4 shrink-0 text-[12px] text-zinc-400">
                      <span className="hidden sm:inline">{ms.phase}</span>
                      <span className="w-20 text-right">{ms.ownerRole}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        }
      >
        {activeBudget && (
          <div className="space-y-4 text-[12.5px]">
            <Field label="科目分类">
              <input
                value={activeBudget.category}
                onChange={(e) => updateBudgetItem(activeBudget.id, { category: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
              />
            </Field>
            <Field label="费用名称">
              <input
                value={activeBudget.name}
                onChange={(e) => updateBudgetItem(activeBudget.id, { name: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
              />
            </Field>
            <Field label="规格与含项说明">
              <textarea
                rows={3}
                value={activeBudget.spec}
                onChange={(e) => updateBudgetItem(activeBudget.id, { spec: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none focus:border-[#225d4e]"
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
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums"
                />
              </Field>
              <Field label="单位">
                <input
                  value={activeBudget.unit}
                  onChange={(e) => updateBudgetItem(activeBudget.id, { unit: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="单价下限 (¥)">
                <input
                  type="number"
                  step={1000}
                  value={activeBudget.unitPriceMin}
                  onChange={(e) =>
                    updateBudgetItem(activeBudget.id, {
                      unitPriceMin: Number(e.target.value) || 0
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums"
                />
              </Field>
              <Field label="单价上限 (¥)">
                <input
                  type="number"
                  step={1000}
                  value={activeBudget.unitPriceMax}
                  onChange={(e) =>
                    updateBudgetItem(activeBudget.id, {
                      unitPriceMax: Number(e.target.value) || 0
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums"
                />
              </Field>
            </div>
            <Field label="优先级">
              <select
                value={activeBudget.priority}
                onChange={(e) =>
                  updateBudgetItem(activeBudget.id, {
                    priority: e.target.value as BudgetItem['priority']
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              >
                <option value="must">必选</option>
                <option value="recommended">推荐</option>
                <option value="optional">备选</option>
              </select>
            </Field>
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
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
                />
              </Field>
              <Field label="参考尺寸">
                <input
                  value={activeMaterial.dimensions}
                  onChange={(e) =>
                    updateMaterialItem(activeMaterial.id, { dimensions: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
                />
              </Field>
            </div>
            <Field label="物料名称">
              <input
                value={activeMaterial.itemName}
                onChange={(e) =>
                  updateMaterialItem(activeMaterial.id, { itemName: e.target.value })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              />
            </Field>
            <Field label="材质与工艺说明">
              <textarea
                rows={3}
                value={activeMaterial.craftSpec}
                onChange={(e) =>
                  updateMaterialItem(activeMaterial.id, { craftSpec: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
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
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums"
                />
              </Field>
              <Field label="单位">
                <input
                  value={activeMaterial.unit}
                  onChange={(e) => updateMaterialItem(activeMaterial.id, { unit: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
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
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums"
                />
              </Field>
            </div>
            <label className="flex items-center justify-between py-2 border-y border-black/[0.06] dark:border-white/[0.07] cursor-pointer">
              <span>支持多城巡展复用</span>
              <input
                type="checkbox"
                checked={activeMaterial.reusable}
                onChange={(e) =>
                  updateMaterialItem(activeMaterial.id, { reusable: e.target.checked })
                }
                className="accent-[#225d4e]"
              />
            </label>
            <Field label="执行备注">
              <textarea
                rows={2}
                value={activeMaterial.notes}
                onChange={(e) => updateMaterialItem(activeMaterial.id, { notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              />
            </Field>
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
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none tabular-nums"
                />
              </Field>
              <Field label="负责角色">
                <input
                  value={activeMilestone.ownerRole}
                  onChange={(e) =>
                    updateMilestone(activeMilestone.id, { ownerRole: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
                />
              </Field>
            </div>
            <Field label="所属阶段">
              <input
                value={activeMilestone.phase}
                onChange={(e) => updateMilestone(activeMilestone.id, { phase: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              />
            </Field>
            <Field label="节点名称">
              <input
                value={activeMilestone.title}
                onChange={(e) => updateMilestone(activeMilestone.id, { title: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              />
            </Field>
            <Field label="关键交付物">
              <textarea
                rows={2}
                value={activeMilestone.deliverable}
                onChange={(e) =>
                  updateMilestone(activeMilestone.id, { deliverable: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              />
            </Field>
            <Field label="风险预警">
              <textarea
                rows={2}
                value={activeMilestone.riskWarning}
                onChange={(e) =>
                  updateMilestone(activeMilestone.id, { riskWarning: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-zinc-50 dark:bg-[#141518] outline-none"
              />
            </Field>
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
